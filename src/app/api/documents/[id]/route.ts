import { asc, eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { latestSummary } from "@/lib/documents";
import { z } from "zod";
import { ApiError } from "@/lib/auth";
import { canManage, getAccessibleDocument, resolveFolder } from "@/lib/teams";

const STUCK_MS = 6 * 60 * 1000;

export const GET = authed<{ id: string }>(async ({ req, user, params }) => {
  let doc = await getAccessibleDocument(user, params.id);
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
      sourceType: doc.sourceType,
      folderId: doc.folderId,
      mine: doc.userId === user.id,
      canManage: canManage(user, doc),
      createdAt: doc.createdAt,
    },
    summary: summary ? { language: summary.outputLanguage, result: summary.result, model: summary.model, createdAt: summary.createdAt } : null,
    languages: langs.map((x) => x.l),
    questions: qs,
  };
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const doc = await getAccessibleDocument(user, params.id);
  if (!canManage(user, doc)) throw new ApiError(403, "forbidden", "Only the uploader or a team admin can delete this");
  // Cascades remove pages, summaries and questions.
  await db.delete(schema.documents).where(eq(schema.documents.id, doc.id));
  return { deleted: true };
});

const Patch = z.object({ folderId: z.string().uuid().nullable() });

/** Move a document into a team folder (shared with the team) or back to My documents (private). */
export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const body = Patch.parse(await req.json());
  const doc = await getAccessibleDocument(user, params.id);
  if (!canManage(user, doc)) throw new ApiError(403, "forbidden", "Only the uploader or a team admin can move this");
  const target = await resolveFolder(user, body.folderId);
  await db.update(schema.documents).set({ ...target, updatedAt: new Date() }).where(eq(schema.documents.id, doc.id));
  return { folderId: target.folderId };
});
