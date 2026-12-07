import type { Instrumentation } from "next";

/** Every uncaught server error (pages, routes, server actions) is recorded and alerted. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err as Error & { digest?: string };
  // Redirects and 404s are control flow, not failures.
  if (typeof e?.digest === "string" && /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK)/.test(e.digest)) return;
  const { recordError } = await import("@/lib/errors");
  await recordError({
    source: "server",
    message: e?.message || String(err),
    path: `${request.method} ${request.path.split("?")[0]}`,
    detail: [`${context.routeType} ${context.routePath}`, e?.digest ? `digest ${e.digest}` : "", e?.stack?.split("\n").slice(0, 8).join("\n")].filter(Boolean).join("\n"),
  });
};
