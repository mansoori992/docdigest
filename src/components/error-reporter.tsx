"use client";

import { useEffect } from "react";

const sent = new Set<string>();

export function reportClientError(message: string, stack?: string) {
  // Extensions and cross-origin scripts report "Script error." with no detail; skip those.
  if (!message || message === "Script error." || sent.has(message) || sent.size > 10) return;
  sent.add(message);
  const body = JSON.stringify({ message: message.slice(0, 500), path: location.pathname, stack: stack?.slice(0, 3000) });
  if (!navigator.sendBeacon?.("/api/client-errors", new Blob([body], { type: "application/json" }))) {
    fetch("/api/client-errors", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  }
}

/** Sends uncaught browser errors to the server so they show up in alerts and the admin page. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (e.filename && !e.filename.startsWith(location.origin)) return;
      reportClientError(e.message, e.error?.stack);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      reportClientError(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
