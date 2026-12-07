"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { PLANS } from "@/lib/plans";

type Props = { t: Dict["pricing"]; loggedIn: boolean; currentPlan?: string; testMode: boolean; billingReady: boolean };

const aed = (fils: number) => (fils / 100).toLocaleString("en-US");

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 shrink-0">
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PricingTable({ t, loggedIn, currentPlan, testMode, billingReady }: Props) {
  const router = useRouter();
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function upgrade(plan: "pro" | "business" = "pro") {
    if (!loggedIn) {
      router.push("/signup?next=/pricing");
      return;
    }
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ interval, plan }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.url) window.location.href = j.url;
    else {
      setErr(j.message ?? "Checkout is unavailable right now.");
      setBusy(false);
    }
  }

  const tiers = [
    { id: "free", plan: PLANS.free, copy: t.free },
    { id: "pro", plan: PLANS.pro, copy: t.pro },
  ] as const;

  return (
    <div>
      <div className="flex justify-center mb-8">
        <div className="inline-flex rounded-xl border border-line bg-card p-1 text-sm" role="tablist">
          {(["month", "year"] as const).map((i) => (
            <button
              key={i}
              role="tab"
              aria-selected={interval === i}
              onClick={() => setInterval(i)}
              className={`px-4 py-1.5 rounded-lg font-semibold ${interval === i ? "bg-ink text-paper" : "text-ink-2"}`}
            >
              {i === "month" ? t.month : t.year}
              {i === "year" && <span className={`ms-2 text-xs ${interval === i ? "text-mark" : "text-green"}`}>{t.save}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {tiers.map(({ id, plan, copy }) => {
          const price = interval === "year" ? plan.priceYearlyFils : plan.priceMonthlyFils;
          const isCurrent = loggedIn && currentPlan === id;
          return (
            <div key={id} className={`card p-6 flex flex-col ${id === "pro" ? "border-ink border-2" : ""}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-xl">{copy.name}</h3>
                {isCurrent && <span className="text-xs font-semibold text-green">{t.current}</span>}
              </div>
              <p className="text-sm text-muted mt-1">{copy.desc}</p>
              <div className="mt-5 flex items-baseline gap-1">
                <span className="text-sm text-muted">AED</span>
                <span className="text-4xl font-semibold tabular-nums">{aed(price)}</span>
                {price > 0 && <span className="text-sm text-muted">{interval === "year" ? t.perYear : t.perMonth}</span>}
              </div>
              <ul className="mt-5 space-y-2 text-sm flex-1">
                <li className="flex gap-2"><Check /> <span><b>{plan.documentsPerMonth}</b> {t.docs}</span></li>
                <li className="flex gap-2"><Check /> <span><b>{plan.maxPages}</b> {t.pages}</span></li>
                <li className="flex gap-2"><Check /> <span><b>{plan.questionsPerMonth}</b> {t.questions}</span></li>
                <li className="flex gap-2"><Check /> <span className="text-ink-2">{t.allFeatures}</span></li>
              </ul>
              <div className="mt-6">
                {id === "free" ? (
                  <Link href={loggedIn ? "/app" : "/signup"} className="btn btn-ghost w-full">{copy.cta}</Link>
                ) : (
                  <button className="btn btn-ink w-full" onClick={() => upgrade("pro")} disabled={busy || isCurrent || currentPlan === "business" || !billingReady}>
                    {busy ? "…" : copy.cta}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div className="card p-6 flex flex-col bg-paper-2/50">
          <h3 className="font-serif text-xl">{t.business.name}</h3>
          <p className="text-sm text-muted mt-1">{t.business.desc}</p>
          <div className="mt-5 flex items-baseline gap-1">
            <span className="text-sm text-muted">AED</span>
            <span className="text-4xl font-semibold tabular-nums">
              {aed(interval === "year" ? PLANS.business.priceYearlyFils : PLANS.business.priceMonthlyFils)}
            </span>
            <span className="text-sm text-muted">{interval === "year" ? t.perYear : t.perMonth}</span>
          </div>
          <ul className="mt-5 space-y-2 text-sm flex-1">
            {t.bizFeatures.map((f) => (
              <li key={f} className="flex gap-2"><Check /> <span>{f}</span></li>
            ))}
          </ul>
          <button
            className="btn btn-ink w-full mt-6"
            onClick={() => upgrade("business")}
            disabled={busy || currentPlan === "business" || !billingReady}
          >
            {currentPlan === "business" ? t.current : busy ? "…" : t.business.cta}
          </button>
          <Link href="/business" className="text-xs text-center text-ink-2 underline mt-3">{t.business.talk}</Link>
        </div>
      </div>
      {err && <p className="mt-4 text-center text-sm text-red">{err}</p>}
      {testMode && <p className="mt-4 text-center text-xs text-muted">{t.testMode}</p>}
    </div>
  );
}
