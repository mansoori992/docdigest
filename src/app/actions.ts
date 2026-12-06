"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { clientIp, createSession, destroySession, getUser, hashPassword, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { LOCALE_COOKIE } from "@/lib/i18n/server";
import { stripe } from "@/lib/billing";

export type FormState = { error?: string } | undefined;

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
