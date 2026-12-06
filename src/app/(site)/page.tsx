import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth";
import { effectivePlan } from "@/lib/plans";
import { billingConfigured, isTestMode } from "@/lib/billing";
import { ExampleBrief } from "@/components/example-brief";
import { PricingTable } from "@/components/pricing-table";

export default async function Home() {
  const [{ t, locale }, user] = await Promise.all([getDict(), getUser()]);
  const [l1, l2, l3] = t.hero.title.split("\n");
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-14 pb-20 grid gap-12 lg:grid-cols-[1.05fr_1fr] items-center">
        <div>
          <p className="text-sm font-semibold text-ink-2">{t.hero.eyebrow}</p>
          <h1 className="font-serif mt-4 text-[2.7rem] sm:text-6xl leading-[1.04] tracking-tight">
            {l1}
            <br />
            <span className="mark">{l2}</span>
            <br />
            {l3}
          </h1>
          <p className="mt-6 text-lg text-ink-2 leading-relaxed max-w-xl">{t.hero.sub}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={user ? "/app" : "/signup"} className="btn btn-ink text-base px-5 py-3.5">{t.hero.cta}</Link>
            <a href="#example" className="btn btn-ghost text-base px-5 py-3.5">{t.hero.cta2}</a>
          </div>
          <p className="mt-4 text-sm text-muted">{t.hero.note}</p>
        </div>
        <div id="example" className="lg:ps-4">
          <ExampleBrief locale={locale} />
        </div>
      </section>

      <section className="border-y border-line bg-card/60">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-serif text-3xl sm:text-4xl tracking-tight max-w-2xl">{t.how.title}</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {t.how.steps.map(([title, body], i) => (
              <li key={title}>
                <div className="font-serif text-5xl text-line">{i + 1}</div>
                <h3 className="mt-2 text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 text-ink-2 leading-relaxed">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-serif text-3xl sm:text-4xl tracking-tight max-w-2xl">{t.features.title}</h2>
        <div className="mt-10 grid gap-x-10 gap-y-9 md:grid-cols-2 lg:grid-cols-3">
          {t.features.items.map(([title, body], i) => (
            <div key={title} className="border-t-2 border-ink pt-4">
              <h3 className="font-semibold text-lg">{i === 0 ? <span className="mark">{title}</span> : title}</h3>
              <p className="mt-2 text-ink-2 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-ink text-paper">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-serif text-3xl sm:text-4xl tracking-tight">{t.personas.title}</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {t.personas.items.map(([who, what]) => (
              <div key={who}>
                <h3 className="font-semibold text-mark">{who}</h3>
                <p className="mt-2 text-paper/80 leading-relaxed">{what}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-5 py-20">
        <div className="text-center mb-10">
          <h2 className="font-serif text-3xl sm:text-4xl tracking-tight">{t.pricing.title}</h2>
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

      <section className="mx-auto max-w-3xl px-5 pb-10">
        <h2 className="font-serif text-3xl tracking-tight mb-6">{t.faq.title}</h2>
        <div className="divide-y divide-line border-y border-line">
          {t.faq.items.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="cursor-pointer list-none flex justify-between gap-4 font-semibold">
                {q}
                <span className="text-muted group-open:rotate-45 transition-transform">+</span>
              </summary>
              <p className="mt-3 text-ink-2 leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
