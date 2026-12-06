import { asc, eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { getOwnedDocument, latestSummary } from "@/lib/documents";

const STUCK_MS = 6 * 60 * 1000;

export const GET = authed<{ id: string }>(async ({ req, user, params }) => {
  let doc = await getOwnedDocument(user.id, params.id);
  // Processing runs in the background; if it died, surface a retryable failure.
  if ((doc.status === "summarizing" || doc.status === "queued") && Date.now() - doc.updatedAt.getTime() > STUCK_MS) {
    const hasSummary = await latestSummary(doc.id);
    const [u] = await db
      .update(schema.documents)
      .set({ status: hasSummary ? "ready" : "failed", errorCode: "timeout", updatedAt: new Date() })
      .where(eq(schema.documents.id, doc.id))
      .returning();
    doc = u;
  }
  const lang = new URL(req.url).searchParams.get("lang") ?? undefined;
  const summary = (lang && (await latestSummary(doc.id, lang))) || (await latestSummary(doc.id));
  const langs = await db
    .selectDistinct({ l: schema.summaries.outputLanguage })
    .from(schema.summaries)
    .where(eq(schema.summaries.documentId, doc.id));
  const qs = await db
    .select({ id: schema.questions.id, question: schema.questions.question, answer: schema.questions.answer, createdAt: schema.questions.createdAt })
    .from(schema.questions)
    .where(eq(schema.questions.documentId, doc.id))
    .orderBy(asc(schema.questions.createdAt));
  return {
    document: {
      id: doc.id,
      title: doc.title,
      filename: doc.filename,
      status: doc.status,
      errorCode: doc.errorCode,
      pageCount: doc.pageCount,
      pagesWithText: doc.pagesWithText,
      outputLanguage: doc.outputLanguage,
      createdAt: doc.createdAt,
    },
    summary: summary ? { language: summary.outputLanguage, result: summary.result, model: summary.model, createdAt: summary.createdAt } : null,
    languages: langs.map((x) => x.l),
    questions: qs,
  };
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const doc = await getOwnedDocument(user.id, params.id);
  // Cascades remove pages, summaries and questions.
  await db.delete(schema.documents).where(eq(schema.documents.id, doc.id));
  return { deleted: true };
});
