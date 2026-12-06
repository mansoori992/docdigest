import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { LeadForm } from "@/components/lead-form";

export const metadata: Metadata = { title: "For teams" };

export default async function BusinessPage() {
  const { locale } = await getDict();
  const ar = locale === "ar";
  const c = ar
    ? {
        h: "مستنداتكم الطويلة، ملخصة بثقة",
        p: "للاستشارات والمكاتب القانونية وفرق المشتريات التي تقرأ كراسات الشروط والعقود والتقارير كل أسبوع.",
        pilot: "برنامج تجريبي مدفوع",
        pilotBody: "من 1,500 إلى 3,000 درهم لأسبوعين إلى أربعة. نعمل على مستنداتكم الفعلية، ونقيس الوقت الموفر، ونسلمكم تقريراً بالنتائج. يُخصم المبلغ من أول اشتراك سنوي.",
        list: ["حدود أعلى ومستندات تصل إلى 300 صفحة", "الدفع بالفاتورة بالدرهم", "اتفاقية معالجة بيانات عند الطلب", "دعم مباشر وتدريب للفريق"],
      }
    : {
        h: "Your team's long documents, briefed with confidence",
        p: "For consultancies, law firms and procurement teams that read RFPs, contracts and reports every week.",
        pilot: "Paid pilot",
        pilotBody: "AED 1,500-3,000 for 2-4 weeks. We run on your real documents, measure the time saved, and hand you a results report. The fee is credited against your first annual plan.",
        list: ["Higher limits and documents up to 300 pages", "Invoice billing in AED", "Data processing agreement on request", "Direct support and team onboarding"],
      };
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 grid gap-12 lg:grid-cols-2">
      <div>
        <h1 className="font-serif text-4xl sm:text-5xl tracking-tight leading-tight">{c.h}</h1>
        <p className="mt-5 text-lg text-ink-2">{c.p}</p>
        <div className="mt-8 border-t-2 border-ink pt-4">
          <h2 className="font-semibold text-lg"><span className="mark">{c.pilot}</span></h2>
          <p className="mt-2 text-ink-2 leading-relaxed">{c.pilotBody}</p>
        </div>
        <ul className="mt-6 space-y-2 text-ink-2">
          {c.list.map((x) => <li key={x}>· {x}</li>)}
        </ul>
      </div>
      <LeadForm ar={ar} />
    </section>
  );
}
