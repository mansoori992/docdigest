"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { clientIp, createSession, destroySession, getUser, hashPassword, sha256, verifyPassword } from "@/lib/auth";
import { resetEmail, sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { rateLimit } from "@/lib/ratelimit";
import { sendVerification } from "@/lib/verify";
import { LOCALE_COOKIE } from "@/lib/i18n/server";
import { stripe } from "@/lib/billing";

export type FormState = { error?: string; ok?: boolean } | undefined;

const Email = z.string().trim().toLowerCase().email().max(200);

function safeNext(next: FormDataEntryValue | null) {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/app";
}

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const email = Email.safeParse(form.get("email"));
  if (!email.success) return { error: "email" };
  const password = String(form.get("password") ?? "");
  if (password.length < 8 || password.length > 200) return { error: "weak" };
  const name = String(form.get("name") ?? "").trim().slice(0, 120) || null;
  if (!(await rateLimit(`signup:${await clientIp()}`, 8, 3600))) return { error: "rate" };
  const exists = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email.data)).limit(1);
  if (exists[0]) return { error: "exists" };
  const jar = await cookies();
  const locale = jar.get(LOCALE_COOKIE)?.value === "ar" ? "ar" : "en";
  const [u] = await db
    .insert(schema.users)
    .values({ email: email.data, name, passwordHash: await hashPassword(password), locale })
    .returning({ id: schema.users.id });
  await createSession(u.id);
  // Best effort: the dashboard offers to resend if this fails.
  await sendVerification({ id: u.id, email: email.data, locale }).catch(() => false);
  redirect(safeNext(form.get("next")));
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const email = Email.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!email.success) return { error: "invalid" };
  if (!(await rateLimit(`login:${await clientIp()}:${email.data}`, 10, 900))) return { error: "rate" };
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email.data)).limit(1);
  // Hash anyway so timing doesn't reveal whether the account exists.
  const ok = u ? await verifyPassword(password, u.passwordHash) : (await hashPassword(password), false);
  if (!u || !ok) return { error: "invalid" };
  await createSession(u.id);
  redirect(safeNext(form.get("next")));
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

export async function setLocaleAction(form: FormData) {
  const locale = form.get("locale") === "ar" ? "ar" : "en";
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  const user = await getUser();
  if (user) await db.update(schema.users).set({ locale }).where(eq(schema.users.id, user.id));
  redirect(safeNext(form.get("back")));
}

export async function deleteAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (form.get("confirm") !== "DELETE") return { error: "confirm" };
  if (user.stripeSubscriptionId && process.env.STRIPE_SECRET_KEY) {
    try {
      await stripe().subscriptions.cancel(user.stripeSubscriptionId);
    } catch {
      // Already canceled or missing; account deletion continues.
    }
  }
  // Cascades remove sessions, documents, pages, summaries, questions and usage.
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  (await cookies()).delete("dd_session");
  redirect("/?deleted=1");
}

const RESET_TTL_MS = 60 * 60 * 1000;

/** Always answers the same way whether or not the account exists. */
export async function requestResetAction(_: FormState, form: FormData): Promise<FormState> {
  const email = Email.safeParse(form.get("email"));
  if (!email.success) return { error: "email" };
  if (!(await rateLimit(`reset:${await clientIp()}`, 5, 3600)) || !(await rateLimit(`reset:${email.data}`, 3, 3600))) return { error: "rate" };
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email.data)).limit(1);
  if (!u) return { ok: true };
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.passwordResets).values({ id: sha256(token), userId: u.id, expiresAt: new Date(Date.now() + RESET_TTL_MS) });
  const sent = await sendEmail({ to: u.email, ...resetEmail(`${appUrl()}/reset?token=${token}`, u.locale === "ar" ? "ar" : "en") });
  return sent ? { ok: true } : { error: "mail" };
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  if (password.length < 8 || password.length > 200) return { error: "weak" };
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { error: "token" };
  if (!(await rateLimit(`resetuse:${await clientIp()}`, 10, 3600))) return { error: "rate" };
  // Claim the token atomically so it can be used only once.
  const [claimed] = await db
    .update(schema.passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.passwordResets.id, sha256(token)), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, new Date())))
    .returning({ userId: schema.passwordResets.userId });
  if (!claimed) return { error: "token" };
  // Opening the emailed link also proves the address is theirs.
  const [u] = await db.select({ v: schema.users.emailVerifiedAt }).from(schema.users).where(eq(schema.users.id, claimed.userId));
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password), emailVerifiedAt: u?.v ?? new Date() })
    .where(eq(schema.users.id, claimed.userId));
  // Log out everywhere else, then start a fresh session here.
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, claimed.userId));
  await createSession(claimed.userId);
  redirect("/app");
}

export async function resendVerificationAction(): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.emailVerifiedAt) return { ok: true };
  if (!(await rateLimit(`verify:${user.id}`, 3, 3600))) return { error: "rate" };
  return (await sendVerification(user)) ? { ok: true } : { error: "mail" };
}
