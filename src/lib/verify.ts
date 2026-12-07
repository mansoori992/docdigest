import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ApiError, sha256, type User } from "@/lib/auth";
import { emailConfigured, sendEmail, verifyEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";

const VERIFY_TTL_MS = 24 * 3600 * 1000;

/**
 * Email confirmation is enforced only when email can actually be sent;
 * otherwise nobody could ever confirm and the app would be unusable.
 */
export const needsVerification = (user: Pick<User, "emailVerifiedAt">) => !user.emailVerifiedAt && emailConfigured();

export function assertVerified(user: Pick<User, "emailVerifiedAt">) {
  if (needsVerification(user)) throw new ApiError(403, "verify_email", "Confirm your email address first");
}

export async function sendVerification(user: Pick<User, "id" | "email" | "locale">): Promise<boolean> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.emailVerifications).values({ id: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + VERIFY_TTL_MS) });
  return sendEmail({ to: user.email, ...verifyEmail(`${appUrl()}/verify?token=${token}`, user.locale === "ar" ? "ar" : "en") });
}

/** Marks the email confirmed. Single-use; returns false for unknown, used or expired tokens. */
export async function consumeVerification(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return false;
  const [row] = await db
    .update(schema.emailVerifications)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.emailVerifications.id, sha256(token)), isNull(schema.emailVerifications.usedAt), gt(schema.emailVerifications.expiresAt, new Date())))
    .returning({ userId: schema.emailVerifications.userId });
  if (!row) return false;
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(and(eq(schema.users.id, row.userId), isNull(schema.users.emailVerifiedAt)));
  return true;
}
