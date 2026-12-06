import Link from "next/link";
import type { Metadata } from "next";
import { getUser, requireUser } from "@/lib/auth";
import { confirmCheckout } from "@/lib/billing";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { effectivePlan } from "@/lib/plans";
import { LocaleSwitch } from "@/components/site";
import { DeleteAccount, ManageBillingButton } from "@/components/settings-client";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings({ searchParams }: PageProps<"/app/settings">) {
  let user = await requireUser();
  const { t, locale } = await getDict();
  const sp = await searchParams;
  if (sp.checkout === "success" && typeof sp.session_id === "string" && (await confirmCheckout(user, sp.session_id))) {
    user = (await getUser()) ?? user;
  }
  const plan = effectivePlan(user);
  const d = user.currentPeriodEnd
    ? new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", { dateStyle: "medium" }).format(user.currentPeriodEnd)
    : null;
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 space-y-6">
      <h1 className="font-serif text-4xl">{t.settings.title}</h1>
      {sp.checkout === "success" && <p className="card p-4 bg-mark-soft font-semibold">{t.settings.checkoutSuccess}</p>}

      <section className="card p-6 space-y-3">
        <h2 className="label">{t.settings.plan}</h2>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-2xl font-semibold capitalize">{plan.id}</div>
            <div className="text-sm text-muted" dir="ltr">{user.email}</div>
            {plan.id !== "free" && d && (
              <div className="text-sm text-ink-2 mt-1">{fmt(user.cancelAtPeriodEnd ? t.settings.ends : t.settings.renews, { date: d })}</div>
            )}
            {user.planStatus === "past_due" && <div className="text-sm text-red mt-1">{t.settings.pastDue}</div>}
          </div>
          {user.stripeCustomerId ? (
            <ManageBillingButton label={t.settings.manage} />
          ) : (
            <Link href="/pricing" className="btn btn-ink">{t.app.upgrade}</Link>
          )}
        </div>
      </section>

      <section className="card p-6 flex items-center justify-between">
        <h2 className="label">{t.settings.language}</h2>
        <LocaleSwitch back="/app/settings" />
      </section>

      <section className="card p-6 space-y-3 border-red/30">
        <h2 className="font-semibold text-red">{t.settings.danger}</h2>
        <p className="text-sm text-ink-2">{t.settings.dangerSub}</p>
        <DeleteAccount t={t.settings} />
      </section>
    </div>
  );
}
