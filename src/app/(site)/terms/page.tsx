import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 space-y-5 leading-relaxed text-ink-2" dir="ltr">
      <h1 className="font-serif text-4xl text-ink">Terms of Service</h1>
      <p className="text-sm text-muted">Last updated: 6 December 2026.</p>
      <p>By using {BRAND.name} you agree to these terms. If you use it for an organization, you confirm you may bind that organization.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">The service</h2>
      <p>{BRAND.name} produces AI-generated summaries, extracted items and answers from documents you provide. Output can be incomplete or wrong. It is a reading aid, not legal, financial, medical or other professional advice. Check important details against the source pages, which we reference for that purpose.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Your content</h2>
      <p>You keep all rights to your documents. You grant us the limited permission needed to process them to provide the service. You confirm you have the right to process each document you add and that it contains no unlawful content.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Plans and payment</h2>
      <p>Paid plans are billed in advance in AED, monthly or yearly, and renew automatically until cancelled. You can cancel at any time from Settings; access continues until the end of the paid period. Fees are non-refundable except where required by law or at our discretion. Usage limits reset on the first day of each calendar month (UTC). We may change prices with 30 days&apos; notice.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Acceptable use</h2>
      <p>Don&apos;t abuse, overload, reverse engineer or resell the service, attempt to access other users&apos; data, or use it to process content you have no right to. We may suspend accounts that do.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Liability</h2>
      <p>The service is provided &quot;as is&quot;. To the extent permitted by law, our total liability is limited to the fees you paid in the 3 months before the claim.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Law</h2>
      <p>These terms are governed by the laws of the United Arab Emirates, as applied in the Emirate of Dubai.</p>
      <p>Contact: <a className="underline" href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a></p>
    </article>
  );
}
