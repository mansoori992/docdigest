"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getUser, sha256, type User } from "@/lib/auth";
import { inviteEmail, sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { rateLimit } from "@/lib/ratelimit";
import { canCreateTeam, isTeamAdmin, seatsLeft, teamActive } from "@/lib/teams";

export type TeamState = { error?: string; ok?: boolean; link?: string; sent?: boolean } | undefined;

const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;
const Name = z.string().trim().min(1).max(80);
const Email = z.string().trim().toLowerCase().email().max(200);

async function me(): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export async function createTeamAction(_: TeamState, form: FormData): Promise<TeamState> {
  const user = await me();
  if (!canCreateTeam(user)) return { error: "plan" };
  const name = Name.safeParse(form.get("name"));
  if (!name.success) return { error: "name" };
  await db.transaction(async (tx) => {
    const [t] = await tx.insert(schema.teams).values({ name: name.data, ownerId: user.id }).returning({ id: schema.teams.id });
    await tx.update(schema.users).set({ teamId: t.id, teamRole: "owner" }).where(eq(schema.users.id, user.id));
    await tx.insert(schema.folders).values({ teamId: t.id, name: "Shared", createdBy: user.id });
  });
  revalidatePath("/app", "layout");
  return { ok: true };
}

export async function inviteAction(_: TeamState, form: FormData): Promise<TeamState> {
  const user = await me();
  if (!isTeamAdmin(user) || !teamActive(user)) return { error: "forbidden" };
  const email = Email.safeParse(form.get("email"));
  if (!email.success) return { error: "email" };
  const role = form.get("role") === "admin" ? "admin" : "member";
  if (!(await rateLimit(`invite:${user.teamId}`, 30, 3600))) return { error: "rate" };
  const [already] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.email, email.data), eq(schema.users.teamId, user.teamId!)))
    .limit(1);
  if (already) return { error: "member" };
  // Re-inviting replaces an open invite instead of taking a second seat.
  await db.delete(schema.teamInvites).where(and(eq(schema.teamInvites.teamId, user.teamId!), eq(schema.teamInvites.email, email.data), isNull(schema.teamInvites.acceptedAt)));
  if ((await seatsLeft(user.teamId!)) <= 0) return { error: "seats" };
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.teamInvites).values({
    id: sha256(token),
    teamId: user.teamId!,
    email: email.data,
    role,
    invitedBy: user.id,
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  });
  const [team] = await db.select({ name: schema.teams.name }).from(schema.teams).where(eq(schema.teams.id, user.teamId!));
  const link = `${appUrl()}/invite?token=${token}`;
  const sent = await sendEmail({ to: email.data, ...inviteEmail(link, team.name, user.name ?? user.email, user.locale === "ar" ? "ar" : "en") });
  revalidatePath("/app/settings");
  return { ok: true, link, sent };
}

export async function cancelInviteAction(form: FormData) {
  const user = await me();
  const id = String(form.get("id") ?? "");
  if (isTeamAdmin(user) && /^[0-9a-f]{64}$/.test(id)) {
    await db.delete(schema.teamInvites).where(and(eq(schema.teamInvites.id, id), eq(schema.teamInvites.teamId, user.teamId!)));
  }
  revalidatePath("/app/settings");
}

export async function acceptInviteAction(_: TeamState, form: FormData): Promise<TeamState> {
  const user = await me();
  const token = String(form.get("token") ?? "");
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { error: "token" };
  const [inv] = await db
    .select()
    .from(schema.teamInvites)
    .where(and(eq(schema.teamInvites.id, sha256(token)), isNull(schema.teamInvites.acceptedAt), gt(schema.teamInvites.expiresAt, new Date())))
    .limit(1);
  if (!inv) return { error: "token" };
  if (inv.email !== user.email.toLowerCase()) return { error: "wrong_account" };
  if (user.teamId && user.teamId !== inv.teamId) return { error: "other_team" };
  const [claimed] = await db
    .update(schema.teamInvites)
    .set({ acceptedAt: new Date() })
    .where(and(eq(schema.teamInvites.id, inv.id), isNull(schema.teamInvites.acceptedAt)))
    .returning({ id: schema.teamInvites.id });
  if (!claimed) return { error: "token" };
  // The invite came by email, so the address is confirmed too.
  await db
    .update(schema.users)
    .set({ teamId: inv.teamId, teamRole: user.teamId === inv.teamId ? user.teamRole : inv.role, emailVerifiedAt: user.emailVerifiedAt ?? new Date() })
    .where(eq(schema.users.id, user.id));
  redirect("/app?joined=1");
}

export async function removeMemberAction(form: FormData) {
  const user = await me();
  const id = String(form.get("id") ?? "");
  if (!isTeamAdmin(user) || !/^[0-9a-f-]{36}$/i.test(id) || id === user.id) return;
  // Owners can't be removed; admins can only be removed by the owner.
  const roles = user.teamRole === "owner" ? ["admin", "member"] : ["member"];
  const [target] = await db.select({ role: schema.users.teamRole }).from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.teamId, user.teamId!)));
  if (!target || !roles.includes(target.role ?? "")) return;
  await db.update(schema.users).set({ teamId: null, teamRole: null }).where(eq(schema.users.id, id));
  revalidatePath("/app/settings");
}

export async function setRoleAction(form: FormData) {
  const user = await me();
  const id = String(form.get("id") ?? "");
  const role = form.get("role") === "admin" ? "admin" : "member";
  if (user.teamRole !== "owner" || !/^[0-9a-f-]{36}$/i.test(id) || id === user.id) return;
  await db
    .update(schema.users)
    .set({ teamRole: role })
    .where(and(eq(schema.users.id, id), eq(schema.users.teamId, user.teamId!), ne(schema.users.teamRole, "owner")));
  revalidatePath("/app/settings");
}

export async function leaveTeamAction() {
  const user = await me();
  if (!user.teamId || user.teamRole === "owner") return;
  await db.update(schema.users).set({ teamId: null, teamRole: null }).where(eq(schema.users.id, user.id));
  redirect("/app/settings");
}

export async function deleteTeamAction(_: TeamState, form: FormData): Promise<TeamState> {
  const user = await me();
  if (user.teamRole !== "owner" || !user.teamId) return { error: "forbidden" };
  if (form.get("confirm") !== "DELETE") return { error: "confirm" };
  // Folders go with the team; every document stays with the person who uploaded it.
  await db.delete(schema.teams).where(and(eq(schema.teams.id, user.teamId), eq(schema.teams.ownerId, user.id)));
  redirect("/app/settings");
}

export async function createFolderAction(_: TeamState, form: FormData): Promise<TeamState> {
  const user = await me();
  if (!user.teamId || !teamActive(user)) return { error: "forbidden" };
  const name = Name.safeParse(form.get("name"));
  if (!name.success) return { error: "name" };
  const [f] = await db.insert(schema.folders).values({ teamId: user.teamId, name: name.data, createdBy: user.id }).returning({ id: schema.folders.id });
  redirect(`/app?folder=${f.id}`);
}

export async function deleteFolderAction(form: FormData) {
  const user = await me();
  const id = String(form.get("id") ?? "");
  if (!isTeamAdmin(user) || !/^[0-9a-f-]{36}$/i.test(id)) return;
  // Documents in it become private to their uploaders again.
  await db.update(schema.documents).set({ folderId: null }).where(and(eq(schema.documents.folderId, id), eq(schema.documents.teamId, user.teamId!)));
  await db.delete(schema.folders).where(and(eq(schema.folders.id, id), eq(schema.folders.teamId, user.teamId!)));
  redirect("/app");
}
