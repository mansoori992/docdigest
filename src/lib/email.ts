import "server-only";
import { BRAND } from "@/lib/brand";

export type Email = { to: string; subject: string; text: string; html?: string };

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);

/**
 * Sends a transactional email through Resend's REST API.
 * Without RESEND_API_KEY: in development the message is logged so links can be clicked;
 * in production it returns false so the caller can tell the user.
 */
export async function sendEmail(msg: Email): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.VERCEL_ENV !== "production") {
      console.info(JSON.stringify({ level: "info", event: "email_dev", to: msg.to, subject: msg.subject, text: msg.text }));
      return true;
    }
    console.error(JSON.stringify({ level: "error", event: "email_not_configured", subject: msg.subject }));
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? `${BRAND.name} <no-reply@${new URL(process.env.APP_URL ?? "https://example.com").hostname}>`,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(JSON.stringify({ level: "error", event: "email_failed", status: res.status, body: (await res.text()).slice(0, 300) }));
      return false;
    }
    return true;
  } catch (e) {
    console.error(JSON.stringify({ level: "error", event: "email_failed", msg: e instanceof Error ? e.message : String(e) }));
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function resetEmail(link: string, locale: "en" | "ar"): Omit<Email, "to"> {
  const ar = locale === "ar";
  const subject = ar ? `استعادة كلمة المرور في ${BRAND.name}` : `Reset your ${BRAND.name} password`;
  const lines = ar
    ? ["طلبت إعادة تعيين كلمة المرور.", "اضغط الرابط التالي لاختيار كلمة مرور جديدة. الرابط صالح لمدة ساعة:", link, "إذا لم تطلب ذلك فتجاهل هذه الرسالة."]
    : ["You asked to reset your password.", "Open this link to choose a new one. It works for 1 hour:", link, "If you didn't ask for this, you can ignore this email."];
  const html = `<div dir="${ar ? "rtl" : "ltr"}" style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#15171c">
<p>${esc(lines[0])}</p><p>${esc(lines[1])}</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#15171c;color:#f6f3ea;padding:10px 18px;border-radius:8px;text-decoration:none">${ar ? "اختر كلمة مرور جديدة" : "Choose a new password"}</a></p>
<p style="color:#666">${esc(lines[3])}</p></div>`;
  return { subject, text: lines.join("\n\n"), html };
}
