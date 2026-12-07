import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { recordError } from "@/lib/errors";

const Body = z.object({
  message: z.string().min(1).max(500),
  path: z.string().max(300).optional(),
  stack: z.string().max(3000).optional(),
});

/** Browser errors. Anonymous, so it is tightly rate limited and stores no user data. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 204 });
  if (!(await rateLimit(`clienterr:${await clientIp()}`, 20, 3600))) return new NextResponse(null, { status: 204 });
  // Paths only, no query strings or document ids.
  const path = (parsed.data.path ?? "").split("?")[0].replace(/\/app\/d\/[^/]+/, "/app/d/:id");
  await recordError({ source: "client", message: parsed.data.message, path, detail: parsed.data.stack ?? null });
  return new NextResponse(null, { status: 204 });
}
