import "server-only";
import { and, asc, count, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ApiError, type User } from "@/lib/auth";
import { effectivePlan, TEAM_SEATS } from "@/lib/plans";

export type Role = "owner" | "admin" | "member";
export type Doc = typeof schema.documents.$inferSelect;

export const isTeamAdmin = (user: Pick<User, "teamId" | "teamRole">) => Boolean(user.teamId) && (user.teamRole === "owner" || user.teamRole === "admin");

/** The team features (invites, new folders) work while the owner's Business plan is active. */
export const teamActive = (user: User) => Boolean(user.teamId) && user.teamPlan === "business";

export async function getTeam(teamId: string) {
  const [t] = await db.select().from(schema.teams).where(eq(schema.teams.id, teamId)).limit(1);
  return t ?? null;
}

export async function listFolders(teamId: string) {
  return db
    .select({ id: schema.folders.id, name: schema.folders.name })
    .from(schema.folders)
    .where(eq(schema.folders.teamId, teamId))
    .orderBy(asc(schema.folders.name));
}

export async function listMembers(teamId: string) {
  return db
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.teamRole })
    .from(schema.users)
    .where(eq(schema.users.teamId, teamId))
    .orderBy(asc(schema.users.createdAt));
}

export async function listPendingInvites(teamId: string) {
  return db
    .select({ id: schema.teamInvites.id, email: schema.teamInvites.email, expiresAt: schema.teamInvites.expiresAt })
    .from(schema.teamInvites)
    .where(and(eq(schema.teamInvites.teamId, teamId), isNull(schema.teamInvites.acceptedAt), gt(schema.teamInvites.expiresAt, new Date())));
}

/** Members plus open invites, so the seat limit can't be passed by inviting many at once. */
export async function seatsUsed(teamId: string): Promise<number> {
  const [[m], [i]] = await Promise.all([
    db.select({ n: count() }).from(schema.users).where(eq(schema.users.teamId, teamId)),
    db
      .select({ n: count() })
      .from(schema.teamInvites)
      .where(and(eq(schema.teamInvites.teamId, teamId), isNull(schema.teamInvites.acceptedAt), gt(schema.teamInvites.expiresAt, new Date()))),
  ]);
  return m.n + i.n;
}

export const seatsLeft = async (teamId: string) => TEAM_SEATS - (await seatsUsed(teamId));

/** A document is visible to its uploader, and to the uploader's team once it is in a team folder. */
export function canSee(user: Pick<User, "id" | "teamId">, doc: Pick<Doc, "userId" | "teamId" | "folderId">) {
  return doc.userId === user.id || (Boolean(user.teamId) && doc.teamId === user.teamId && Boolean(doc.folderId));
}

/** Delete, move or rename: the uploader, or a team owner/admin for team documents. */
export function canManage(user: Pick<User, "id" | "teamId" | "teamRole">, doc: Pick<Doc, "userId" | "teamId" | "folderId">) {
  return doc.userId === user.id || (canSee(user, doc) && isTeamAdmin(user));
}

export async function getAccessibleDocument(user: User, id: string): Promise<Doc> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "not_found");
  const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, id)).limit(1);
  if (!doc || !canSee(user, doc)) throw new ApiError(404, "not_found");
  return doc;
}

/** Validates a folder id for the user's team; returns the team id to store on the document. */
export async function resolveFolder(user: User, folderId: string | null | undefined): Promise<{ teamId: string | null; folderId: string | null }> {
  if (!folderId) return { teamId: null, folderId: null };
  if (!user.teamId) throw new ApiError(404, "folder_not_found");
  const [f] = await db
    .select({ id: schema.folders.id })
    .from(schema.folders)
    .where(and(eq(schema.folders.id, folderId), eq(schema.folders.teamId, user.teamId)))
    .limit(1);
  if (!f) throw new ApiError(404, "folder_not_found");
  return { teamId: user.teamId, folderId: f.id };
}

/** Business owners without a team can create one. */
export function canCreateTeam(user: User) {
  return !user.teamId && effectivePlan({ ...user, teamPlan: undefined }).id === "business";
}
