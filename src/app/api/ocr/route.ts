import { z } from "zod";
import { authed } from "@/lib/api";
import { assertVerified } from "@/lib/verify";
import { ApiError } from "@/lib/auth";
import { effectivePlan, LIMITS } from "@/lib/plans";
import { getUsage } from "@/lib/usage";
import { rateLimit } from "@/lib/ratelimit";
import { transcribePage } from "@/lib/ai/provider";

export const maxDuration = 120;

// One rendered page as base64 JPEG. The image is read and discarded; it is never stored.
const Body = z.object({
  image: z.string().min(100).max(Math.ceil((LIMITS.maxOcrImageBytes * 4) / 3)),
  page: z.number().int().min(1).max(1000),
});

export const POST = authed(async ({ req, user }) => {
  const body = Body.parse(await req.json());
  assertVerified(user);
  if (!body.image.startsWith("/9j/")) throw new ApiError(415, "unsupported_type", "Expected a JPEG page image");
  const plan = effectivePlan(user);

  // Scanned pages are only read for an upload the user can still make this month.
  const usage = await getUsage(user.id);
  if (usage.documents >= plan.documentsPerMonth)
    throw new ApiError(402, "quota_exceeded", "You've used all documents in your plan this month");
  if (!(await rateLimit(`ocr:${user.id}`, plan.ocrPagesPerDocument * 3, 3600)))
    throw new ApiError(429, "rate_limited", "Too many scanned pages in a short time, please wait");

  const res = await transcribePage(body.image);
  return { page: body.page, text: res.data.slice(0, LIMITS.maxPageChars) };
});
