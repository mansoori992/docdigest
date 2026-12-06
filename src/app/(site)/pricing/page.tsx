import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth";
import { effectivePlan } from "@/lib/plans";
import { billingConfigured, isTestMode } from "@/lib/billing";
import { PricingTable } from "@/components/pricing-table";

export const metadata: Metadata = { title: "Pricing" };

export default async function PricingPage() {
  const [{ t }, user] = await Promise.all([getDict(), getUser()]);
  return (
    <section className="mx-auto max-w-6xl px-5 py-16">
      <div className="text-center mb-10">
        <h1 className="font-serif text-4xl sm:text-5xl tracking-tight">{t.pricing.title}</h1>
        <p className="mt-3 text-ink-2">{t.pricing.sub}</p>
      </div>
      <PricingTable
        t={t.pricing}
        loggedIn={!!user}
        currentPlan={user ? effectivePlan(user).id : undefined}
        testMode={isTestMode()}
        billingReady={billingConfigured()}
      />
    </section>
  );
}
