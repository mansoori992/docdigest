import Link from "next/link";
import type { Metadata } from "next";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getUser, sha256 } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { JoinForm } from "@/components/team-client";

export const metadata: Metadata = { title: "Join a team", robots: { index: false }, referrer: "no-referrer" };

export default async function InvitePage({ searchParams }: PageProps<"/invite">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(sp.token) ? sp.token : "";
  const { t } = await getDict();
  const [inv] = token
    ? await db
        .select({ email: schema.teamInvites.email, team: schema.teams.name, inviter: schema.users.name, inviterEmail: schema.users.email })
        .from(schema.teamInvites)
        .innerJoin(schema.teams, eq(schema.teamInvites.teamId, schema.teams.id))
        .leftJoin(schema.users, eq(schema.teamInvites.invitedBy, schema.users.id))
        .where(and(eq(schema.teamInvites.id, sha256(token)), isNull(schema.teamInvites.acceptedAt), gt(schema.teamInvites.expiresAt, new Date())))
        .limit(1)
    : [];
  if (!inv)
    return (
      <div className="card p-8 text-center space-y-3">
        <p className="text-ink-2">{t.team.errors.token}</p>
        <Link href="/app" className="btn btn-ghost inline-flex">{t.verify.go}</Link>
      </div>
    );
  const user = await getUser();
  const next = encodeURIComponent(`/invite?token=${token}`);
  return (
    <div className="card p-8 space-y-4">
      <h1 className="font-serif text-3xl">{fmt(t.team.joinTitle, { team: inv.team })}</h1>
      <p className="text-ink-2">{fmt(t.team.joinSub, { inviter: inv.inviter || inv.inviterEmail || "", email: inv.email, brand: BRAND.name })}</p>
      {user ? (
        user.email === inv.email ? (
          <JoinForm t={t.team} token={token} />
        ) : (
          <p className="text-sm text-red">{t.team.errors.wrong_account}</p>
        )
      ) : (
        <>
          <p className="text-sm">{fmt(t.team.loginFirst, { email: inv.email })}</p>
          <div className="flex gap-2">
            <Link href={`/login?next=${next}`} className="btn btn-ghost flex-1">{t.nav.login}</Link>
            <Link href={`/signup?next=${next}`} className="btn btn-ink flex-1">{t.nav.signup}</Link>
          </div>
        </>
      )}
    </div>
  );
}
