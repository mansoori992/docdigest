import { after } from "next/server";
import { eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { ApiError } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { effectivePlan } from "@/lib/plans";
import { reserve } from "@/lib/usage";
import { processDocument } from "@/lib/documents";
import { getAccessibleDocument } from "@/lib/teams";

export const maxDuration = 300;

/** Retry a failed document. The failed attempt's quota was released, so reserve again. */
export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const doc = await getAccessibleDocument(user, params.id);
  if (doc.status !== "failed") throw new ApiError(409, "not_failed");
  if (doc.errorCode === "ai_refused") throw new ApiError(422, "ai_refused", "This document can't be processed");
  if (!(await reserve(user.id, "documents", effectivePlan(user).documentsPerMonth)))
    throw new ApiError(402, "quota_exceeded", "You've used all documents in your plan this month");
  await db.update(schema.documents).set({ status: "queued", errorCode: null, updatedAt: new Date() }).where(eq(schema.documents.id, doc.id));
  after(() => processDocument(doc.id, { language: doc.outputLanguage, isFirst: true }));
  return { status: "queued" };
});
