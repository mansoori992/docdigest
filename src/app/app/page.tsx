import Link from "next/link";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { effectivePlan, nextResetDate } from "@/lib/plans";
import { getUsage } from "@/lib/usage";
import { Uploader } from "@/components/uploader";

export const metadata: Metadata = { title: "My documents" };

function Meter({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  return (
    <div className="h-1.5 rounded-full bg-paper-2 overflow-hidden">
      <div className={`h-full ${pct >= 100 ? "bg-red" : "bg-ink"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default async function Dashboard() {
  const user = await requireUser();
  const { t, locale } = await getDict();
  const plan = effectivePlan(user);
  const [usage, docs] = await Promise.all([
    getUsage(user.id),
    db
      .select({ id: schema.documents.id, title: schema.documents.title, status: schema.documents.status, pageCount: schema.documents.pageCount, createdAt: schema.documents.createdAt })
      .from(schema.documents)
      .where(eq(schema.documents.userId, user.id))
      .orderBy(desc(schema.documents.createdAt))
      .limit(50),
  ]);
  const canUpload = usage.documents < plan.documentsPerMonth;
  const dateFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", { day: "numeric", month: "short" });

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 grid gap-10 lg:grid-cols-[1fr_300px]">
      <div className="space-y-10 min-w-0">
        <Uploader t={t.app} locale={locale} maxPages={plan.maxPages} maxOcrPages={plan.ocrPagesPerDocument} canUpload={canUpload} />
        <section>
          <h2 className="font-serif text-2xl mb-4">{t.app.history}</h2>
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
