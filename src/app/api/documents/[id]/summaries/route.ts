import { after } from "next/server";
import { z } from "zod";
import { count, eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { ApiError } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { effectivePlan } from "@/lib/plans";
import { rateLimit } from "@/lib/ratelimit";
import { latestSummary, processDocument } from "@/lib/documents";
import { getAccessibleDocument } from "@/lib/teams";

export const maxDuration = 300;

const Body = z.object({ language: z.enum(["en", "ar"]) });

/** Generate the summary in another output language (no extra document charge). */
export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const { language } = Body.parse(await req.json());
  const doc = await getAccessibleDocument(user, params.id);
  if (doc.status !== "ready") throw new ApiError(409, "not_ready", "The document is still processing");
  if (await latestSummary(doc.id, language)) return { status: "ready" };
  const [{ n }] = await db.select({ n: count() }).from(schema.summaries).where(eq(schema.summaries.documentId, doc.id));
  if (n >= effectivePlan(user).summariesPerDocument)
    throw new ApiError(402, "summary_limit", "You've reached the number of summaries for this document on your plan");
  if (!(await rateLimit(`summary:${user.id}`, 6, 600))) throw new ApiError(429, "rate_limited");
  await db.update(schema.documents).set({ status: "summarizing", updatedAt: new Date() }).where(eq(schema.documents.id, doc.id));
  after(() => processDocument(doc.id, { language, isFirst: false }));
  return { status: "summarizing" };
});
