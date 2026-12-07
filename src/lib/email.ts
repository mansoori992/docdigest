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
  // RESEND_API_KEY=log (outside production) logs emails instead of sending, for local testing.
  if (!key || (key === "log" && process.env.VERCEL_ENV !== "production")) {
    if (key === "log" || process.env.VERCEL_ENV !== "production") {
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

/** A short bilingual message with one button. */
function buttonEmail(o: { locale: "en" | "ar"; subject: string; intro: string[]; button: string; link: string; footer: string }): Omit<Email, "to"> {
  const ar = o.locale === "ar";
  const html = `<div dir="${ar ? "rtl" : "ltr"}" style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#15171c">
${o.intro.map((l) => `<p>${esc(l)}</p>`).join("")}
<p><a href="${esc(o.link)}" style="display:inline-block;background:#15171c;color:#f6f3ea;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(o.button)}</a></p>
<p style="color:#666;font-size:13px">${esc(o.link)}</p>
<p style="color:#666">${esc(o.footer)}</p></div>`;
  return { subject: o.subject, text: [...o.intro, o.link, o.footer].join("\n\n"), html };
}

export function resetEmail(link: string, locale: "en" | "ar"): Omit<Email, "to"> {
  const ar = locale === "ar";
  return buttonEmail({
    locale,
    link,
    subject: ar ? `استعادة كلمة المرور في ${BRAND.name}` : `Reset your ${BRAND.name} password`,
    intro: ar
      ? ["طلبت إعادة تعيين كلمة المرور.", "اضغط الرابط التالي لاختيار كلمة مرور جديدة. الرابط صالح لمدة ساعة."]
      : ["You asked to reset your password.", "Open this link to choose a new one. It works for 1 hour."],
    button: ar ? "اختر كلمة مرور جديدة" : "Choose a new password",
    footer: ar ? "إذا لم تطلب ذلك فتجاهل هذه الرسالة." : "If you didn't ask for this, you can ignore this email.",
  });
}

export function verifyEmail(link: string, locale: "en" | "ar"): Omit<Email, "to"> {
  const ar = locale === "ar";
  return buttonEmail({
    locale,
    link,
    subject: ar ? `أكّد بريدك في ${BRAND.name}` : `Confirm your email for ${BRAND.name}`,
    intro: ar
      ? [`مرحباً بك في ${BRAND.name}.`, "أكّد بريدك لتبدأ برفع مستنداتك. الرابط صالح لمدة 24 ساعة."]
      : [`Welcome to ${BRAND.name}.`, "Confirm your email to start uploading documents. The link works for 24 hours."],
    button: ar ? "أكّد البريد" : "Confirm email",
    footer: ar ? "إذا لم تنشئ حساباً فتجاهل هذه الرسالة." : "If you didn't create an account, you can ignore this email.",
  });
}

export function inviteEmail(link: string, team: string, inviter: string, locale: "en" | "ar"): Omit<Email, "to"> {
  const ar = locale === "ar";
  return buttonEmail({
    locale,
    link,
    subject: ar ? `دعوة للانضمام إلى ${team} على ${BRAND.name}` : `Join ${team} on ${BRAND.name}`,
    intro: ar
      ? [`دعاك ${inviter} للانضمام إلى فريق ${team} على ${BRAND.name}.`, "ستتمكن من رؤية المستندات المشتركة في مجلدات الفريق. الدعوة صالحة لمدة 7 أيام."]
      : [`${inviter} invited you to join the ${team} team on ${BRAND.name}.`, "You'll see the documents shared in the team's folders. The invite works for 7 days."],
    button: ar ? "انضم إلى الفريق" : "Join the team",
    footer: ar ? "إذا لم تتوقع هذه الدعوة فتجاهلها." : "If you weren't expecting this, you can ignore it.",
  });
}
