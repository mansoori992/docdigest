import Link from "next/link";
import type { Metadata } from "next";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { effectivePlan, nextResetDate } from "@/lib/plans";
import { getUsage } from "@/lib/usage";
import { Uploader } from "@/components/uploader";
import { ConfirmButton, NewFolderForm, VerifyBanner } from "@/components/team-client";
import { isTeamAdmin, listFolders, teamActive } from "@/lib/teams";
import { needsVerification } from "@/lib/verify";
import { deleteFolderAction } from "@/app/team-actions";

export const metadata: Metadata = { title: "My documents" };

function Meter({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  return (
    <div className="h-1.5 rounded-full bg-paper-2 overflow-hidden">
      <div className={`h-full ${pct >= 100 ? "bg-red" : "bg-ink"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default async function Dashboard({ searchParams }: PageProps<"/app">) {
  const user = await requireUser();
  const { t, locale } = await getDict();
  const sp = await searchParams;
  const plan = effectivePlan(user);
  const folders = user.teamId ? await listFolders(user.teamId) : [];
  const folder = folders.find((f) => f.id === sp.folder) ?? null;
  const cols = {
    id: schema.documents.id,
    title: schema.documents.title,
    status: schema.documents.status,
    pageCount: schema.documents.pageCount,
    createdAt: schema.documents.createdAt,
    folderId: schema.documents.folderId,
    by: schema.users.name,
    byEmail: schema.users.email,
  };
  const [usage, docs] = await Promise.all([
    getUsage(user.id),
    db
      .select(cols)
      .from(schema.documents)
      .innerJoin(schema.users, eq(schema.documents.userId, schema.users.id))
      .where(
        folder
          ? and(eq(schema.documents.folderId, folder.id), eq(schema.documents.teamId, user.teamId!))
          : eq(schema.documents.userId, user.id),
      )
      .orderBy(desc(schema.documents.createdAt))
      .limit(50),
  ]);
  const unverified = needsVerification(user);
  const canUpload = usage.documents < plan.documentsPerMonth && !unverified;
  const dateFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", { day: "numeric", month: "short" });
  const folderName = new Map(folders.map((f) => [f.id, f.name]));
  const tab = (active: boolean) => `px-3 py-1.5 rounded-lg text-sm whitespace-nowrap ${active ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2"}`;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 grid gap-10 lg:grid-cols-[1fr_300px]">
      <div className="space-y-10 min-w-0">
        {unverified && <VerifyBanner t={t.verify} email={user.email} />}
        {sp.joined === "1" && <p className="card p-4 bg-mark-soft font-semibold">{t.app.joined}</p>}
        <Uploader
          t={t.app}
          locale={locale}
          maxPages={plan.maxPages}
          maxOcrPages={plan.ocrPagesPerDocument}
          canUpload={canUpload}
          folders={teamActive(user) ? folders : []}
          defaultFolder={folder?.id ?? ""}
          key={folder?.id ?? "mine"}
        />
        <section>
          {folders.length > 0 ? (
            <nav className="flex flex-wrap items-center gap-1 mb-4" aria-label={t.app.teamDocs}>
              <Link href="/app" className={tab(!folder)}>{t.app.history}</Link>
              {folders.map((f) => (
                <Link key={f.id} href={`/app?folder=${f.id}`} className={tab(folder?.id === f.id)}>{f.name}</Link>
              ))}
              {teamActive(user) && <NewFolderForm t={t.app} />}
            </nav>
          ) : (
            <h2 className="font-serif text-2xl mb-4">{t.app.history}</h2>
          )}
          {folder && (
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-serif text-2xl">{folder.name}</h2>
              {isTeamAdmin(user) && (
                <form action={deleteFolderAction}>
                  <input type="hidden" name="id" value={folder.id} />
                  <ConfirmButton label={t.app.deleteFolder} confirm={t.app.deleteFolderConfirm} className="text-sm text-muted hover:text-red" />
                </form>
              )}
            </div>
          )}
          {docs.length === 0 ? (
            <p className="text-ink-2">{t.app.empty}</p>
          ) : (
            <ul className="card divide-y divide-line">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link href={`/app/d/${d.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-paper/60">
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold truncate">{d.title}</span>
                      <span className="text-xs text-muted">
                        {dateFmt.format(d.createdAt)} · {d.pageCount} {t.app.pages}
                        {folder && <> · {fmt(t.app.by, { name: d.by || d.byEmail })}</>}
                        {!folder && d.folderId && folderName.has(d.folderId) && <> · {t.doc.folder}: {folderName.get(d.folderId)}</>}
                      </span>
                    </span>
                    <span
                      className={`text-xs font-semibold rounded-full px-2.5 py-1 ${
                        d.status === "ready" ? "bg-paper-2 text-ink-2" : d.status === "failed" ? "bg-red/10 text-red" : "bg-mark-soft text-ink"
                      }`}
                    >
                      {t.app.status[d.status as keyof typeof t.app.status] ?? d.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <aside className="space-y-4">
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold capitalize">{plan.id}</span>
            {plan.id === "free" && <Link href="/pricing" className="btn btn-sm btn-ink">{t.app.upgrade}</Link>}
          </div>
          <div className="space-y-1.5 text-sm">
            <div>{fmt(t.app.usage, { used: usage.documents, limit: plan.documentsPerMonth })}</div>
            <Meter used={usage.documents} limit={plan.documentsPerMonth} />
          </div>
          <div className="space-y-1.5 text-sm">
            <div>{fmt(t.app.qusage, { used: usage.questions, limit: plan.questionsPerMonth })}</div>
            <Meter used={usage.questions} limit={plan.questionsPerMonth} />
          </div>
          <p className="text-xs text-muted">{fmt(t.app.resets, { date: dateFmt.format(nextResetDate()) })}</p>
        </div>
      </aside>
    </div>
  );
}
