import "server-only";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { ApiError, assertSameOrigin, getUser, type User } from "@/lib/auth";

type Handler<C> = (ctx: { req: Request; user: User; params: C }) => Promise<Response | object>;

/** Wraps an authenticated JSON API route with consistent errors and request ids. */
export function authed<C = Record<string, string>>(handler: Handler<C>) {
  return async (req: Request, ctx: { params: Promise<C> }) => {
    const requestId = randomUUID();
    try {
      if (req.method !== "GET") await assertSameOrigin();
      const user = await getUser();
      if (!user) throw new ApiError(401, "unauthorized");
      const params = ctx?.params ? await ctx.params : ({} as C);
      const out = await handler({ req, user, params });
      if (out instanceof Response) return out;
      return NextResponse.json(out, { headers: { "x-request-id": requestId } });
    } catch (err) {
      return errorResponse(err, requestId);
    }
  };
}

export async function errorResponse(err: unknown, requestId: string = randomUUID()) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.code, message: err.message, requestId }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json({ error: "invalid_request", issues: err.issues.slice(0, 5), requestId }, { status: 400 });
  }
  console.error(JSON.stringify({ level: "error", requestId, msg: err instanceof Error ? err.message : String(err) }));
  // Handled here, so Next never sees it: report it ourselves.
  const { recordError } = await import("@/lib/errors");
  await recordError({
    source: "server",
    message: err instanceof Error ? err.message : String(err),
    path: "api",
    detail: [`request ${requestId}`, err instanceof Error ? err.stack?.split("\n").slice(0, 8).join("\n") : ""].join("\n"),
  });
  return NextResponse.json({ error: "internal_error", requestId }, { status: 500 });
}
