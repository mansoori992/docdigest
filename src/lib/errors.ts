import "server-only";
import { createHash } from "node:crypto";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { BRAND } from "@/lib/brand";

export type ErrorReport = { source: "server" | "client"; message: string; path?: string | null; detail?: string | null };

const ALERT_EVERY_MS = 60 * 60 * 1000;

/** Ids, numbers and long tokens vary per request; strip them so one bug is one group. */
export function normalize(s: string): string {
  return s
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
    .replace(/[A-Za-z0-9_-]{24,}/g, ":tok")
    .replace(/\d+/g, "N")
    .slice(0, 300);
}

export const fingerprint = (r: ErrorReport) => createHash("sha256").update(`${r.source}|${normalize(r.message)}|${normalize(r.path ?? "")}`).digest("hex").slice(0, 32);

function alertRecipients(): string[] {
  return (process.env.ALERT_EMAILS ?? process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Records an error, grouped by fingerprint, and emails the admins the first time a
 * group appears and then at most once an hour while it keeps happening.
 * Never throws: error reporting must not cause errors.
 */
export async function recordError(r: ErrorReport): Promise<void> {
  try {
    const fp = fingerprint(r);
    const message = r.message.slice(0, 500);
    const rows = await sql`
      insert into app_errors (fingerprint, source, message, path, detail)
      values (${fp}, ${r.source}, ${message}, ${r.path?.slice(0, 300) ?? null}, ${r.detail?.slice(0, 4000) ?? null})
      on conflict (fingerprint) do update set count = app_errors.count + 1, last_seen = now(),
        message = excluded.message, detail = coalesce(excluded.detail, app_errors.detail)
      returning count, last_alert_at`;
    const row = rows[0];
    const due = !row.last_alert_at || Date.now() - new Date(row.last_alert_at).getTime() > ALERT_EVERY_MS;
    const to = alertRecipients();
    if (!due || to.length === 0) return;
    // Claim the alert slot first so concurrent errors send one email.
    const claimed = await sql`
      update app_errors set last_alert_at = now()
      where fingerprint = ${fp} and (last_alert_at is null or last_alert_at < now() - interval '1 hour')
      returning fingerprint`;
    if (!claimed.length) return;
    const text = [
      `${r.source === "server" ? "Server" : "Browser"} error on ${BRAND.name} (seen ${row.count} time${row.count === 1 ? "" : "s"}).`,
      `Message: ${message}`,
      `Where: ${r.path ?? "unknown"}`,
      r.detail ? `Detail:\n${r.detail.slice(0, 1500)}` : "",
      `All errors: ${appUrl()}/admin#errors`,
    ]
      .filter(Boolean)
      .join("\n\n");
    for (const addr of to) await sendEmail({ to: addr, subject: `[${BRAND.name}] ${message.slice(0, 80)}`, text });
  } catch (e) {
    console.error(JSON.stringify({ level: "error", event: "record_error_failed", msg: e instanceof Error ? e.message : String(e) }));
  }
}

export async function recentErrors(limit = 30) {
  return sql`select fingerprint, source, message, path, detail, count, first_seen, last_seen
             from app_errors order by last_seen desc limit ${limit}`;
}
