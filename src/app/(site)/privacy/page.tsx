import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 space-y-5 leading-relaxed text-ink-2" dir="ltr">
      <h1 className="font-serif text-4xl text-ink">Privacy Policy</h1>
      <p className="text-sm text-muted">Last updated: 6 December 2026. This English version governs; an Arabic translation is available on request.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">What we collect</h2>
      <p><b>Account data:</b> your email, optional name, a salted hash of your password, language preference, and subscription status.</p>
      <p><b>Document text:</b> when you add a PDF or Word file, the file is read inside your browser. The file itself is never uploaded or stored. If a page is scanned (an image with no text layer), or you add photos of pages, an image of each page alone is sent to our AI provider to read its text, and the image is discarded straight after. We store the extracted text of each page, the brief we generate, and your questions and answers, so you can reopen them and ask follow-up questions. On a Business team, a document you put in a team folder is visible to the members of that team; documents outside team folders stay visible only to you. When something breaks, we record the error message and the page it happened on, without document contents, so we can fix it.</p>
      <p><b>Usage and billing:</b> counts of documents and questions per month, AI processing cost metadata (never content), and payment records from our payment processor. We never see or store your card number.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">How we use it</h2>
      <p>Only to provide the service: generating briefs and answers, enforcing plan limits, billing, security and support. We do not sell your data and we do not use your documents to train AI models.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Processors</h2>
      <ul className="list-disc ps-6 space-y-1">
        <li>Anthropic (AI model provider): document text and questions are sent to generate briefs and answers. Under Anthropic&apos;s commercial terms, API inputs are not used to train models.</li>
        <li>Stripe (payments): billing details and payment processing.</li>
        <li>Vercel (hosting) and Neon (database): application hosting and encrypted storage. Vercel Web Analytics counts page views without cookies and without document contents.</li>
        <li>Resend (email): sends account emails such as password resets, email confirmation and team invites.</li>
      </ul>
      <p>These providers may process data outside the UAE. We will publish data location options for business customers.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Retention and deletion</h2>
      <p>Document text, briefs and answers are kept until you delete the document or your account. Deleting is immediate in our database; encrypted backups roll off within 30 days. You can delete your account at any time from Settings.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Security</h2>
      <p>Traffic is encrypted (HTTPS). Access to each document is restricted to its owner. We log operational metadata only, never document content. No system is perfectly secure; avoid uploading documents you are not permitted to share with a processor.</p>
      <h2 className="font-semibold text-ink text-xl pt-4">Contact</h2>
      <p>Questions or requests: <a className="underline" href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a>.</p>
    </article>
  );
}
