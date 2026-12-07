import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { sql } from "@/lib/db";
import { getUser, isAdmin } from "@/lib/auth";
import { SiteHeader } from "@/components/site";
import { recentErrors } from "@/lib/errors";

export const metadata: Metadata = { title: "Admin" };

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="card p-5">
      <div className="label">{label}</div>
      <div className="text-3xl font-semibold tabular-nums mt-1">{value}</div>
      {sub && <div className="text-xs text-muted mt-1">{sub}</div>}
    </div>
  );
}

const usd = (micros: number) => `$${(micros / 1e6).toFixed(2)}`;

export default async function Admin() {
  const user = await getUser();
  if (!isAdmin(user)) notFound();
  // Aggregates only. No document content is read here.
  const [[u], [d], [s], [spend], [fb], leads] = await Promise.all([
    sql`select count(*)::int total,
          count(*) filter (where created_at > now() - interval '7 days')::int week,
          count(*) filter (where plan <> 'free' and plan_status in ('active','past_due'))::int paying,
          count(*) filter (where plan = 'pro' and plan_status = 'active' and plan_interval = 'month')::int pro_m,
          count(*) filter (where plan = 'pro' and plan_status = 'active' and plan_interval = 'year')::int pro_y,
          count(*) filter (where plan = 'business' and plan_status = 'active' and plan_interval = 'month')::int biz_m,
          count(*) filter (where plan = 'business' and plan_status = 'active' and plan_interval = 'year')::int biz_y,
          (select count(*) from teams)::int teams
        from users`,
    sql`select count(*)::int total,
          count(*) filter (where created_at > now() - interval '30 days')::int month,
          count(*) filter (where status = 'failed' and created_at > now() - interval '30 days')::int failed,
          coalesce(sum(page_count) filter (where created_at > now() - interval '30 days'),0)::int pages
        from documents`,
    sql`select coalesce(avg(latency_ms),0)::int latency, coalesce(avg(cost_micros),0)::bigint cost_per_doc,
          coalesce(percentile_cont(0.5) within group (order by latency_ms),0)::int p50
        from summaries where created_at > now() - interval '30 days'`,
    sql`select coalesce(sum(cost_micros) filter (where day = current_date),0)::bigint today,
          coalesce(sum(cost_micros) filter (where day > current_date - 30),0)::bigint month
        from ai_spend`,
    sql`select count(*) filter (where rating = 1)::int up, count(*) filter (where rating = -1)::int down from feedback`,
    sql`select name, email, company, team_size, created_at from leads order by created_at desc limit 20`,
  ]);
  const errors = await recentErrors();
  const mrr = u.pro_m * 59 + Math.round((u.pro_y * 590) / 12) + u.biz_m * 999 + Math.round((u.biz_y * 9990) / 12);
  return (
    <>
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-5 py-10 space-y-8">
        <h1 className="font-serif text-4xl">Admin</h1>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Users" value={u.total} sub={`+${u.week} in 7 days`} />
          <Stat label="Paying" value={u.paying} sub={`Pro ${u.pro_m + u.pro_y} · Business ${u.biz_m + u.biz_y} · ${u.teams} teams`} />
          <Stat label="MRR (est.)" value={`AED ${mrr.toLocaleString()}`} />
          <Stat label="Feedback" value={`${fb.up}👍 ${fb.down}👎`} />
          <Stat label="Documents (30d)" value={d.month} sub={`${d.pages} pages · ${d.total} all-time`} />
          <Stat label="Failure rate (30d)" value={d.month ? `${Math.round((d.failed / d.month) * 100)}%` : "–"} sub={`${d.failed} failed`} />
          <Stat label="Time to brief" value={`${(s.p50 / 1000).toFixed(1)}s`} sub={`median · avg ${(s.latency / 1000).toFixed(1)}s`} />
          <Stat label="AI cost" value={usd(Number(spend.month))} sub={`today ${usd(Number(spend.today))} · ${usd(Number(s.cost_per_doc))}/doc`} />
        </div>
        <section id="errors">
          <h2 className="font-serif text-2xl mb-3">Errors</h2>
          <div className="card divide-y divide-line text-sm">
            {errors.length === 0 && <p className="p-4 text-muted">No errors recorded.</p>}
            {errors.map((e) => (
              <details key={e.fingerprint} className="p-4">
                <summary className="cursor-pointer flex flex-wrap gap-x-4 gap-y-1">
                  <span className="text-xs rounded bg-paper-2 px-1.5">{e.source}</span>
                  <b className="flex-1 min-w-0 truncate">{e.message}</b>
                  <span className="text-muted">{e.path}</span>
                  <span className="tabular-nums">×{e.count}</span>
                  <span className="text-muted">{new Date(e.last_seen).toISOString().slice(0, 16).replace("T", " ")}</span>
                </summary>
                {e.detail && <pre className="mt-2 text-xs whitespace-pre-wrap text-ink-2" dir="ltr">{e.detail}</pre>}
              </details>
            ))}
          </div>
        </section>
        <section>
          <h2 className="font-serif text-2xl mb-3">Business leads</h2>
          <div className="card divide-y divide-line text-sm">
            {leads.length === 0 && <p className="p-4 text-muted">No leads yet.</p>}
            {leads.map((l, i) => (
              <div key={i} className="p-4 flex flex-wrap gap-x-6 gap-y-1">
                <b>{l.name}</b>
                <span dir="ltr">{l.email}</span>
                <span>{l.company}</span>
                <span className="text-muted">{l.team_size}</span>
                <span className="text-muted">{new Date(l.created_at).toISOString().slice(0, 10)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
