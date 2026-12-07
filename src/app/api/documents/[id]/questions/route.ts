import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { assertVerified } from "@/lib/verify";
import { ApiError } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { effectivePlan, LIMITS } from "@/lib/plans";
import { release, reserve } from "@/lib/usage";
import { rateLimit } from "@/lib/ratelimit";
import { getPages } from "@/lib/documents";
import { getAccessibleDocument } from "@/lib/teams";
import { answer } from "@/lib/ai/provider";
import { selectPagesForQuestion } from "@/lib/ai/retrieval";
import { buildPageIndex, verifyEvidence } from "@/lib/ai/verify";
import type { StoredAnswer } from "@/lib/ai/schemas";

export const maxDuration = 120;

const Body = z.object({ question: z.string().trim().min(2).max(LIMITS.maxQuestionChars), language: z.enum(["en", "ar"]) });

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  assertVerified(user);
  const { question, language } = Body.parse(await req.json());
  const doc = await getAccessibleDocument(user, params.id);
  if (doc.status !== "ready") throw new ApiError(409, "not_ready", "The document is still processing");
  if (!(await rateLimit(`qa:${user.id}`, 20, 60))) throw new ApiError(429, "rate_limited", "Slow down a little and try again");
  if (!(await reserve(user.id, "questions", effectivePlan(user).questionsPerMonth)))
    throw new ApiError(402, "quota_exceeded", "You've used all questions in your plan this month");

  try {
    const pages = await getPages(doc.id);
    const { pages: context } = selectPagesForQuestion(pages, question);
    const prior = await db
      .select({ question: schema.questions.question, answer: schema.questions.answer })
      .from(schema.questions)
      .where(eq(schema.questions.documentId, doc.id))
      .orderBy(asc(schema.questions.createdAt));
    const history = prior.slice(-4).map((p) => ({ question: p.question, answer: (p.answer as StoredAnswer | null)?.answer ?? "" }));

    const res = await answer({ title: doc.title, pages: context, totalPages: doc.pageCount, question, history, outputLanguage: language });
    const idx = buildPageIndex(pages);
    const citations = res.data.citations.map((c) => {
      const v = verifyEvidence(idx, [c.page], c.quote);
      return { page: v.pages[0] ?? c.page, quote: c.quote, verified: v.verified };
    }).filter((c) => idx.norm.has(c.page));
    const stored: StoredAnswer = { ...res.data, citations };

    const [row] = await db
      .insert(schema.questions)
      .values({ documentId: doc.id, question, answer: stored, costMicros: res.costMicros })
      .returning({ id: schema.questions.id, createdAt: schema.questions.createdAt });
    return { id: row.id, question, answer: stored, createdAt: row.createdAt };
  } catch (err) {
    await release(user.id, "questions");
    throw err;
  }
});
