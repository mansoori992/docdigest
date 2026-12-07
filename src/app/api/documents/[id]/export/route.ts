import { asc, eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { ApiError } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { latestSummary } from "@/lib/documents";
import { getAccessibleDocument } from "@/lib/teams";
import { summaryToMarkdown } from "@/lib/export";
import { BRAND } from "@/lib/brand";
import type { StoredAnswer, StoredSummary } from "@/lib/ai/schemas";

export const GET = authed<{ id: string }>(async ({ req, user, params }) => {
  const doc = await getAccessibleDocument(user, params.id);
  const url = new URL(req.url);
  const lang = url.searchParams.get("lang") ?? doc.outputLanguage;
  const summary = (await latestSummary(doc.id, lang)) ?? (await latestSummary(doc.id));
  if (!summary) throw new ApiError(404, "no_summary");
  const qa = await db
    .select({ question: schema.questions.question, answer: schema.questions.answer })
    .from(schema.questions)
    .where(eq(schema.questions.documentId, doc.id))
    .orderBy(asc(schema.questions.createdAt));
  const md = summaryToMarkdown(
    summary.result as StoredSummary,
    { filename: doc.filename, language: summary.outputLanguage, brand: BRAND.name },
    qa.map((q) => ({ question: q.question, answer: q.answer as StoredAnswer | null })),
  );
  const format = url.searchParams.get("format") === "txt" ? "txt" : "md";
  const name = (doc.title || "summary").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 80) || "summary";
  return new Response(md, {
    headers: {
      "content-type": format === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8",
      "content-disposition": `attachment; filename="summary.${format}"; filename*=UTF-8''${encodeURIComponent(name)}.${format}`,
      "cache-control": "no-store",
    },
  });
});
