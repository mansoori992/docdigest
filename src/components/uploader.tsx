"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Dict, Locale } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import { extractPdf, PdfError, renderPagesToJpeg, SCANNED_PAGE_CHARS } from "@/lib/pdf-client";

type Props = { t: Dict["app"]; locale: Locale; maxPages: number; maxOcrPages: number; canUpload: boolean };

export function Uploader({ t, locale, maxPages, maxOcrPages, canUpload }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [lang, setLang] = useState<Locale>(locale);
  const [phase, setPhase] = useState<"idle" | "reading" | "ocr" | "uploading">("idle");
  const [progress, setProgress] = useState<[number, number]>([0, 0]);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  async function handle(file: File | undefined) {
    if (!file || phase !== "idle") return;
    setError(null);
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setError(t.errors.notPdf);
      return;
    }
    try {
      setPhase("reading");
      const { pages, byteSize } = await extractPdf(file, (d, n) => setProgress([d, n]));
      if (pages.length > maxPages) throw Object.assign(new Error(), { api: "too_many_pages" });
      const textChars = pages.reduce((a, p) => a + p.trim().length, 0);
      const scanned = pages.flatMap((p, i) => (p.trim().length < SCANNED_PAGE_CHARS ? [i + 1] : []));
      if (scanned.length > 0) {
        // Read scanned pages with AI vision. If there are more than the plan allows,
        // the document must still have enough real text to stand on its own.
        if (scanned.length > maxOcrPages && textChars < 200) throw Object.assign(new Error(), { api: "too_many_scanned" });
        const toRead = scanned.slice(0, maxOcrPages);
        setPhase("ocr");
        setProgress([0, toRead.length]);
        let done = 0;
        await renderPagesToJpeg(file, toRead, async (n, image) => {
          const r = await fetch("/api/ocr", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ page: n, image }),
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw Object.assign(new Error(), { api: j.error ?? "ocr_failed" });
          pages[n - 1] = j.text ?? "";
          setProgress([++done, toRead.length]);
        });
      }
      const chars = pages.reduce((a, p) => a + p.trim().length, 0);
      if (chars < 200) throw Object.assign(new Error(), { api: "no_text" });
      setPhase("uploading");
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filename: file.name.toLowerCase().endsWith(".pdf") ? file.name : `${file.name}.pdf`,
          byteSize,
          outputLanguage: lang,
          idempotencyKey: `${file.name}:${file.size}:${file.lastModified}:${lang}`.slice(0, 64),
          pages,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(), { api: j.error ?? "generic" });
      router.push(`/app/d/${j.id}`);
    } catch (e) {
      const code = e instanceof PdfError ? e.code : (e as { api?: string }).api ?? "generic";
      setError((t.errors as Record<string, string>)[code] ?? t.errors.generic);
      setPhase("idle");
      if (input.current) input.current.value = "";
    }
  }

  const busy = phase !== "idle";
  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-disabled={!canUpload || busy}
        onClick={() => canUpload && !busy && input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && canUpload && !busy && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (canUpload) handle(e.dataTransfer.files?.[0]);
        }}
        className={`relative rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
          drag ? "border-ink bg-mark-soft" : "border-line bg-card hover:border-ink-2"
        } ${!canUpload ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
      >
        <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => handle(e.target.files?.[0])} />
        <svg width="44" height="44" viewBox="0 0 32 32" className="mx-auto" aria-hidden="true">
          <rect x="6" y="3" width="20" height="26" rx="3" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.6" />
          <rect x="8.5" y="13" width="15" height="5" rx="1.5" fill="var(--mark)" />
          <path d="M16 23v-8m0 0l-3 3m3-3l3 3" stroke="var(--ink)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
        {busy ? (
          <div className="mt-4" aria-live="polite">
            <p className="font-semibold">{phase === "reading" ? t.reading : phase === "ocr" ? t.ocr : t.uploading}</p>
            {(phase === "reading" || phase === "ocr") && progress[1] > 0 && (
              <p className="text-sm text-muted mt-1 tabular-nums">{progress[0]} / {progress[1]}</p>
            )}
          </div>
        ) : (
          <>
            <p className="mt-4 text-lg font-semibold">{t.uploadTitle}</p>
            <p className="text-ink-2">{t.uploadSub}</p>
            <p className="mt-3 text-xs text-muted">{fmt(t.uploadLimits, { pages: maxPages })}</p>
          </>
        )}
      </div>
      <div className="mt-3 flex items-center gap-3 text-sm">
        <span className="text-muted">{t.outputLang}:</span>
        {(["en", "ar"] as const).map((l) => (
          <button
            key={l}
            onClick={() => setLang(l)}
            disabled={busy}
            className={`px-3 py-1 rounded-lg border ${lang === l ? "border-ink bg-ink text-paper" : "border-line bg-card"}`}
          >
            {l === "en" ? "English" : "العربية"}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red">{error}</p>}
    </div>
  );
}
