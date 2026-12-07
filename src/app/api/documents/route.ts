import { after } from "next/server";
import { z } from "zod";
import { and, desc, eq, lt } from "drizzle-orm";
import { authed } from "@/lib/api";
import { ApiError } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { effectivePlan, LIMITS } from "@/lib/plans";
import { reserve } from "@/lib/usage";
import { rateLimit } from "@/lib/ratelimit";
import { processDocument } from "@/lib/documents";
import { resolveFolder } from "@/lib/teams";
import { assertVerified } from "@/lib/verify";

export const maxDuration = 300;

const Body = z.object({
  filename: z.string().min(1).max(255),
  byteSize: z.number().int().positive().max(LIMITS.maxFileBytes),
  title: z.string().max(200).optional(),
  outputLanguage: z.enum(["en", "ar"]),
  idempotencyKey: z.string().min(8).max(64),
  sourceType: z.enum(["pdf", "docx", "image"]).default("pdf"),
  folderId: z.string().uuid().optional(),
  pages: z.array(z.string().max(LIMITS.maxPageChars * 2)).min(1).max(1000),
});

export const POST = authed(async ({ req, user }) => {
  const body = Body.parse(await req.json());
  assertVerified(user);
  const plan = effectivePlan(user);

  // Idempotent: a retried upload returns the existing document.
  const existing = await db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(and(eq(schema.documents.userId, user.id), eq(schema.documents.idempotencyKey, body.idempotencyKey)))
    .limit(1);
  if (existing[0]) return { id: existing[0].id, duplicate: true };

  const ext = body.filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const allowed = { pdf: ["pdf"], docx: ["docx"], image: ["jpg", "jpeg", "png", "webp", "heic", "heif"] }[body.sourceType];
  if (!allowed.includes(ext)) throw new ApiError(415, "unsupported_type", "Upload a PDF, Word (.docx) or photo");
  const target = await resolveFolder(user, body.folderId);
  if (body.pages.length > plan.maxPages)
    throw new ApiError(413, "too_many_pages", `Your plan supports up to ${plan.maxPages} pages per document`);

  const pages = body.pages.map((t) => t.replace(/\u0000/g, "").slice(0, LIMITS.maxPageChars));
  const charCount = pages.reduce((a, p) => a + p.trim().length, 0);
  if (charCount > LIMITS.maxTotalChars) throw new ApiError(413, "too_much_text", "This document is too long to process in one go");
  if (charCount < LIMITS.minUsefulChars)
    throw new ApiError(422, "no_text", "We couldn't find readable text in this file.");

  if (!(await rateLimit(`upload:${user.id}`, 10, 600))) throw new ApiError(429, "rate_limited", "Too many uploads, please wait a few minutes");
  if (!(await reserve(user.id, "documents", plan.documentsPerMonth)))
    throw new ApiError(402, "quota_exceeded", "You've used all documents in your plan this month");

  const title = (body.title?.trim() || body.filename.replace(/\.[a-z0-9]+$/i, "")).slice(0, 200);
  const [doc] = await db
    .insert(schema.documents)
    .values({
      userId: user.id,
      title,
      filename: body.filename.slice(0, 255),
      byteSize: body.byteSize,
      pageCount: pages.length,
      charCount,
      pagesWithText: pages.filter((p) => p.trim().length > 20).length,
      status: "queued",
      outputLanguage: body.outputLanguage,
      idempotencyKey: body.idempotencyKey,
      sourceType: body.sourceType,
      ...target,
    })
    .returning({ id: schema.documents.id });

  for (let i = 0; i < pages.length; i += 100) {
    await db.insert(schema.documentPages).values(
      pages.slice(i, i + 100).map((text, j) => ({ documentId: doc.id, pageNumber: i + j + 1, text })),
    );
  }

  after(() => processDocument(doc.id, { language: body.outputLanguage, isFirst: true }));
  return { id: doc.id };
});

export const GET = authed(async ({ req, user }) => {
  const url = new URL(req.url);
  const before = url.searchParams.get("before");
  const where = before
    ? and(eq(schema.documents.userId, user.id), lt(schema.documents.createdAt, new Date(before)))
    : eq(schema.documents.userId, user.id);
  const rows = await db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      status: schema.documents.status,
      pageCount: schema.documents.pageCount,
      outputLanguage: schema.documents.outputLanguage,
      createdAt: schema.documents.createdAt,
    })
    .from(schema.documents)
    .where(where)
    .orderBy(desc(schema.documents.createdAt))
    .limit(30);
  return { documents: rows, next: rows.length === 30 ? rows[29].createdAt : null };
});
