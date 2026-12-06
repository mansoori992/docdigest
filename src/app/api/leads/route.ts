import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { clientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { errorResponse } from "@/lib/api";

const Body = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  company: z.string().trim().max(200).optional(),
  teamSize: z.string().trim().max(40).optional(),
  message: z.string().trim().max(2000).optional(),
  website: z.string().max(0).optional(), // honeypot
});

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    if (!(await rateLimit(`lead:${await clientIp()}`, 5, 3600))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    await db.insert(schema.leads).values({ name: body.name, email: body.email, company: body.company, teamSize: body.teamSize, message: body.message });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
