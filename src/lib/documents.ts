import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ApiError } from "@/lib/auth";
import { release } from "@/lib/usage";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { summarize } from "@/lib/ai/provider";
import { buildPageIndex, verifyEvidence } from "@/lib/ai/verify";
import type { StoredSummary, Summary } from "@/lib/ai/schemas";

export async function getOwnedDocument(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "not_found");
  const rows = await db
    .select()
    .from(schema.documents)
    .where(and(eq(schema.documents.id, id), eq(schema.documents.userId, userId)))
    .limit(1);
  if (!rows[0]) throw new ApiError(404, "not_found");
  return rows[0];
}

export async function getPages(documentId: string) {
  return db
    .select({ pageNumber: schema.documentPages.pageNumber, text: schema.documentPages.text })
    .from(schema.documentPages)
    .where(eq(schema.documentPages.documentId, documentId))
    .orderBy(asc(schema.documentPages.pageNumber));
}

export async function latestSummary(documentId: string, language?: string) {
  const where = language
    ? and(eq(schema.summaries.documentId, documentId), eq(schema.summaries.outputLanguage, language))
    : eq(schema.summaries.documentId, documentId);
  const rows = await db.select().from(schema.summaries).where(where).orderBy(desc(schema.summaries.createdAt)).limit(1);
  return rows[0] ?? null;
}

export function verifySummary(s: Summary, pages: { pageNumber: number; text: string }[], pagesWithText: number): StoredSummary {
  const idx = buildPageIndex(pages);
  const fix = <T extends { pages: number[]; quote: string }>(items: T[]) =>
    items.map((it) => {
      const v = verifyEvidence(idx, it.pages, it.quote);
      return { ...it, pages: v.pages, verified: v.verified };
    });
  return {
    ...s,
    keyTakeaways: fix(s.keyTakeaways),
    decisions: fix(s.decisions),
    actions: fix(s.actions),
    deadlines: fix(s.deadlines),
    keyFigures: fix(s.keyFigures),
    sections: s.sections.map((sec) => ({ ...sec, pages: sec.pages.filter((p) => idx.norm.has(p)) })),
    coverage: { pagesProcessed: pages.length, totalPages: pages.length, pagesWithText },
  };
}

/**
 * Generate and store a summary for a document. Runs after the upload response
 * returns. On failure the document is marked failed and the quota is released.
 */
export async function processDocument(documentId: string, opts: { language: string; chargeOnFailure?: boolean; isFirst: boolean }) {
  const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, documentId)).limit(1);
  if (!doc) return;
  try {
    await db.update(schema.documents).set({ status: "summarizing", updatedAt: new Date() }).where(eq(schema.documents.id, documentId));
    const pages = await getPages(documentId);
    const res = await summarize({ title: doc.title, pages, totalPages: doc.pageCount, outputLanguage: opts.language });
    const stored = verifySummary(res.data, pages, doc.pagesWithText);
    await db.insert(schema.summaries).values({
      documentId,
      outputLanguage: opts.language,
      result: stored,
      model: res.model,
      promptVersion: PROMPT_VERSION,
      inputTokens: res.usage.inputTokens + res.usage.cacheRead + res.usage.cacheWrite,
      outputTokens: res.usage.outputTokens,
      costMicros: res.costMicros,
      latencyMs: res.latencyMs,
    });
    await db
      .update(schema.documents)
      .set({
        status: "ready",
        errorCode: null,
        detectedLanguage: res.data.detectedLanguage,
        title: opts.isFirst && res.data.title ? res.data.title.slice(0, 200) : doc.title,
        updatedAt: new Date(),
      })
      .where(eq(schema.documents.id, documentId));
    console.log(JSON.stringify({ level: "info", event: "summary_ready", documentId, model: res.model, latencyMs: res.latencyMs, costMicros: res.costMicros, pages: doc.pageCount }));
  } catch (err) {
    const code = err instanceof ApiError ? err.code : "processing_failed";
    console.error(JSON.stringify({ level: "error", event: "summary_failed", documentId, code, msg: err instanceof Error ? err.message : String(err) }));
    // A re-generation failure keeps the previous summary usable.
    const hasSummary = !opts.isFirst && (await latestSummary(documentId));
    await db
      .update(schema.documents)
      .set({ status: hasSummary ? "ready" : "failed", errorCode: code, updatedAt: new Date() })
      .where(eq(schema.documents.id, documentId));
    if (opts.isFirst && !opts.chargeOnFailure) await release(doc.userId, "documents");
  }
}
