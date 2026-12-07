"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Dict, Locale } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import type { StoredAnswer, StoredSummary } from "@/lib/ai/schemas";
import { summaryToMarkdown } from "@/lib/export";
import { BRAND } from "@/lib/brand";

type T = Dict["doc"];
type DocData = {
  document: { id: string; title: string; filename: string; status: string; errorCode: string | null; pageCount: number; pagesWithText: number; outputLanguage: string; canManage?: boolean };
  summary: { language: string; result: StoredSummary; model: string } | null;
  languages: string[];
  questions: { id: string; question: string; answer: StoredAnswer | null }[];
};

const dirOf = (l: string) => (l === "ar" ? "rtl" : "ltr");

function Evidence({ pages, quote, verified, t }: { pages: number[]; quote?: string; verified?: boolean; t: T }) {
  const [open, setOpen] = useState(false);
  if (!pages.length && !quote) return null;
  return (
    <span className="inline">
      {" "}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={verified === false ? t.unverified : quote ? `${t.verified} ${pages.join(", ")}` : undefined}
        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 align-baseline text-[0.7rem] font-semibold tabular-nums whitespace-nowrap ${
          verified === false ? "border-red/40 text-red bg-red/5" : "border-line text-ink-2 bg-paper hover:border-ink-2"
        }`}
      >
        {verified === false && <span aria-hidden>⚠︎</span>}
        {t.page} {pages.join(", ") || "?"}
      </button>
      {open && quote && (
        <span className="block mt-1.5 mb-1 text-[0.85rem] text-ink-2 border-s-2 border-mark ps-3" dir="auto">
          “<span className="bg-mark-soft">{quote}</span>”
          {verified === false && <span className="block text-xs text-red mt-1">{t.unverified}</span>}
        </span>
      )}
    </span>
  );
}

function Section({ title, children, empty, t }: { title: string; children: React.ReactNode; empty?: boolean; t: T }) {
  return (
    <section className="pt-7">
      <h2 className="label uppercase-none text-[0.8rem] mb-3 tracking-normal">{title}</h2>
      {empty ? <p className="text-sm text-muted">{t.noneFound}</p> : children}
    </section>
  );
}

export function DocView({ id, t, locale }: { id: string; t: T; locale: Locale }) {
  const router = useRouter();
  const [data, setData] = useState<DocData | null>(null);
  const [lang, setLang] = useState<string | null>(null);
  const [tab, setTab] = useState<"brief" | "plain">("brief");
  const [copied, setCopied] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [rated, setRated] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const switchingRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/documents/${id}${lang ? `?lang=${lang}` : ""}`, { cache: "no-store" });
    if (r.status === 404) return router.replace("/app");
    if (!r.ok) return;
    const j: DocData = await r.json();
    setData(j);
    const want = switchingRef.current;
    if (want && j.languages.includes(want) && j.document.status === "ready") {
      switchingRef.current = null;
      setSwitching(null);
      setLang(want);
    }
  }, [id, lang, router]);

  useEffect(() => {
    // Fetching on mount; state is set after the network round-trip, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const status = data?.document.status;
  useEffect(() => {
    if (status !== "queued" && status !== "summarizing") return;
    const h = setInterval(load, 2500);
    return () => clearInterval(h);
  }, [status, load]);


  if (!data) return <div className="mx-auto max-w-6xl px-5 py-16 text-muted">…</div>;
  const { document: doc, summary } = data;
  const s = summary?.result;
  const sLang = summary?.language ?? doc.outputLanguage;

  async function switchLang(l: string) {
    if (data!.languages.includes(l)) return setLang(l);
    setSwitching(l);
    switchingRef.current = l;
    const r = await fetch(`/api/documents/${id}/summaries`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ language: l }) });
    if (!r.ok) {
      setSwitching(null);
      switchingRef.current = null;
      const j = await r.json().catch(() => ({}));
      alertInline(j.message ?? "Error");
    }
    load();
  }
  function alertInline(msg: string) {
    setErrMsg(msg);
    setTimeout(() => setErrMsg(null), 5000);
  }

  async function retry() {
    const r = await fetch(`/api/documents/${id}/retry`, { method: "POST" });
    if (!r.ok) alertInline((await r.json().catch(() => ({}))).message ?? "Error");
    load();
  }
  async function del() {
    if (!confirm(t.confirmDelete)) return;
    await fetch(`/api/documents/${id}`, { method: "DELETE" });
    router.push("/app");
    router.refresh();
  }
  async function copy() {
    if (!s) return;
    await navigator.clipboard.writeText(summaryToMarkdown(s, { filename: doc.filename, language: sLang, brand: BRAND.name }, data!.questions));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  async function rate(r: 1 | -1) {
    setRated(true);
    await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ documentId: id, rating: r }) });
  }

  const processing = (doc.status === "queued" || doc.status === "summarizing") && !s;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-6">
        <Link href="/app" className="text-sm text-ink-2 hover:text-ink"><span className="inline-block rtl:rotate-180">←</span> {t.back}</Link>
        {s && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">{t.showIn}</span>
            {(["en", "ar"] as const).map((l) => (
              <button key={l} data-brief-lang={l} onClick={() => switchLang(l)} disabled={!!switching}
                className={`btn btn-sm ${sLang === l ? "btn-ink" : "btn-ghost"}`}>
                {switching === l ? t.generating : l === "en" ? "English" : "العربية"}
              </button>
            ))}
            <span className="w-px h-6 bg-line mx-1" />
            <button onClick={copy} className="btn btn-sm btn-ghost">{copied ? t.copied : t.copy}</button>
            <a href={`/api/documents/${id}/export?lang=${sLang}`} className="btn btn-sm btn-ghost">{t.download}</a>
            <button onClick={() => window.print()} className="btn btn-sm btn-ghost">{t.print}</button>
            {doc.canManage !== false && <button onClick={del} className="btn btn-sm btn-ghost text-red">{t.delete}</button>}
          </div>
        )}
      </div>
      {errMsg && <p role="alert" className="no-print mb-4 text-sm text-red">{errMsg}</p>}

      {processing && (
        <div className="card p-10 text-center" aria-live="polite">
          <div className="mx-auto h-2 w-48 rounded-full bg-paper-2 overflow-hidden">
            <div className="h-full w-1/3 bg-mark animate-[slide_1.4s_ease-in-out_infinite]" />
          </div>
          <h1 className="font-serif text-2xl mt-6">{fmt(t.processing, { pages: doc.pageCount })}</h1>
          <p className="text-ink-2 mt-2">{t.processingSub}</p>
          <p className="text-sm text-muted mt-6 truncate" dir="auto">{doc.filename}</p>
          <style>{`@keyframes slide{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}`}</style>
        </div>
      )}

      {doc.status === "failed" && !s && (
        <div className="card p-10 text-center">
          <h1 className="font-serif text-2xl">{t.failed}</h1>
          <p className="text-sm text-muted mt-2">{doc.errorCode}</p>
          {doc.errorCode !== "ai_refused" && <button onClick={retry} className="btn btn-ink mt-6">{t.retry}</button>}
        </div>
      )}

      {s && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
          <article className="card p-6 sm:p-9" dir={dirOf(sLang)} lang={sLang}>
            <p className="text-xs text-muted" dir="auto">{t.source}: {doc.filename} · {s.documentType} · {fmt(t.coverage, { withText: s.coverage.pagesWithText, total: s.coverage.totalPages })}</p>
            <h1 className="font-serif text-3xl sm:text-4xl leading-tight mt-2">{s.title}</h1>

            <div className="no-print mt-6 inline-flex rounded-xl border border-line p-1 text-sm">
              {(["brief", "plain"] as const).map((x) => (
                <button key={x} onClick={() => setTab(x)} className={`px-3.5 py-1.5 rounded-lg font-semibold ${tab === x ? "bg-ink text-paper" : "text-ink-2"}`}>
                  {x === "brief" ? t.brief : t.plain}
                </button>
              ))}
            </div>

            {tab === "plain" ? (
              <div className="mt-6 text-[1.05rem] leading-[1.8] whitespace-pre-line">{s.plainLanguage}</div>
            ) : (
              <>
                <Section title={t.overview} t={t}>
                  <p className="text-[1.08rem] leading-[1.75]">{s.overview}</p>
                </Section>

                <Section title={t.takeaways} empty={!s.keyTakeaways.length} t={t}>
                  <ul className="space-y-3">
                    {s.keyTakeaways.map((k, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="mt-2.5 h-1.5 w-1.5 rounded-full bg-ink shrink-0" />
                        <span className="leading-relaxed">{k.text}<Evidence pages={k.pages} quote={k.quote} verified={k.verified} t={t} /></span>
                      </li>
                    ))}
                  </ul>
                </Section>

                {(s.actions.length > 0 || s.deadlines.length > 0 || s.decisions.length > 0) && (
                  <>
                    <Section title={t.actions} empty={!s.actions.length} t={t}>
                      <div className="border border-line rounded-xl divide-y divide-line">
                        {s.actions.map((a, i) => (
                          <div key={i} className="px-4 py-3 flex gap-3">
                            <span className="mt-1 h-4 w-4 rounded border border-ink-2 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="leading-relaxed">{a.task}<Evidence pages={a.pages} quote={a.quote} verified={a.verified} t={t} /></div>
                              <div className="text-xs text-muted mt-1">
                                {t.owner}: <span className={a.owner ? "text-ink-2" : "italic"}>{a.owner ?? t.notSpecified}</span> · {t.due}: <span className={a.due ? "text-ink-2 font-semibold" : "italic"}>{a.due ?? t.notSpecified}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Section>
                    <Section title={t.deadlines} empty={!s.deadlines.length} t={t}>
                      <ul className="space-y-2">
                        {s.deadlines.map((d, i) => (
                          <li key={i} className="flex gap-3">
                            <span className="font-semibold whitespace-nowrap"><span className="mark">{d.date}</span></span>
                            <span>{d.what}<Evidence pages={d.pages} quote={d.quote} verified={d.verified} t={t} /></span>
                          </li>
                        ))}
                      </ul>
                    </Section>
                    <Section title={t.decisions} empty={!s.decisions.length} t={t}>
                      <ul className="space-y-2">
                        {s.decisions.map((d, i) => (
                          <li key={i}>{d.text}<Evidence pages={d.pages} quote={d.quote} verified={d.verified} t={t} /></li>
                        ))}
                      </ul>
                    </Section>
                  </>
                )}

                {s.keyFigures.length > 0 && (
                  <Section title={t.figures} t={t}>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {s.keyFigures.map((f, i) => (
                        <div key={i} className="rounded-xl border border-line p-3">
                          <dt className="text-xs text-muted">{f.label}</dt>
                          <dd className="font-semibold text-lg">{f.value}<Evidence pages={f.pages} quote={f.quote} verified={f.verified} t={t} /></dd>
                        </div>
                      ))}
                    </dl>
                  </Section>
                )}

                {s.sections.length > 0 && (
                  <Section title={t.sections} t={t}>
                    <div className="space-y-4">
                      {s.sections.map((x, i) => (
                        <div key={i}>
                          <h3 className="font-semibold">{x.heading}<Evidence pages={x.pages} t={t} /></h3>
                          <p className="text-ink-2 leading-relaxed mt-1">{x.summary}</p>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {s.limitations.length > 0 && (
                  <Section title={t.limitations} t={t}>
                    <ul className="text-sm text-ink-2 space-y-1">{s.limitations.map((l, i) => <li key={i}>· {l}</li>)}</ul>
                  </Section>
                )}
              </>
            )}
            <p className="mt-10 pt-5 border-t border-line text-xs text-muted">{t.model}</p>
            <div className="no-print mt-3 flex items-center gap-2 text-sm text-ink-2">
              {rated ? <span>{t.thanks}</span> : (
                <>
                  <span>{t.helpful}</span>
                  <button onClick={() => rate(1)} className="btn btn-sm btn-ghost" aria-label="Yes">👍</button>
                  <button onClick={() => rate(-1)} className="btn btn-sm btn-ghost" aria-label="No">👎</button>
                </>
              )}
            </div>
          </article>

          <QaPanel id={id} t={t} lang={sLang} locale={locale} initial={data.questions} suggestions={s.suggestedQuestions} />
        </div>
      )}
    </div>
  );
}

function QaPanel({ id, t, lang, initial, suggestions }: { id: string; t: T; lang: string; locale: Locale; initial: DocData["questions"]; suggestions: string[] }) {
  const [items, setItems] = useState(initial);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [items.length, busy]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setErr(null);
    setQ("");
    const r = await fetch(`/api/documents/${id}/questions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text, language: lang }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setItems((x) => [...x, { id: j.id, question: j.question, answer: j.answer }]);
    else {
      setErr(j.message ?? "Error");
      setQ(text);
    }
    setBusy(false);
  }

  return (
    <aside className="no-print card p-5 lg:sticky lg:top-20 flex flex-col max-h-[calc(100vh-6rem)]" dir={dirOf(lang)}>
      <h2 className="font-serif text-xl">{t.ask}</h2>
      <div className="mt-4 flex-1 overflow-y-auto space-y-5 min-h-24">
        {items.length === 0 && !busy && (
          <div>
            <p className="label mb-2">{t.suggested}</p>
            <div className="flex flex-col gap-2">
              {suggestions.slice(0, 4).map((s) => (
                <button key={s} onClick={() => ask(s)} className="text-start text-sm rounded-xl border border-line px-3 py-2 hover:border-ink-2">{s}</button>
              ))}
            </div>
          </div>
        )}
        {items.map((it) => (
          <div key={it.id} className="space-y-2">
            <p className="font-semibold">{it.question}</p>
            {it.answer && (
              <div className="text-[0.95rem] leading-relaxed">
                {!it.answer.found && <span className="inline-block mb-1 text-xs font-semibold rounded-full bg-paper-2 px-2 py-0.5">{t.notFound}</span>}
                {it.answer.isInference && it.answer.found && <span className="inline-block mb-1 text-xs font-semibold rounded-full bg-mark-soft px-2 py-0.5">{t.inference}</span>}
                <p className="whitespace-pre-line text-ink-2">{it.answer.answer}</p>
                {it.answer.citations.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {it.answer.citations.map((c, i) => (
                      <div key={i} className="text-sm"><Evidence pages={[c.page]} quote={c.quote} verified={c.verified} t={t} /></div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && <p className="text-sm text-muted" aria-live="polite">{t.thinking}</p>}
        <div ref={end} />
      </div>
      {err && <p role="alert" className="text-sm text-red mt-2">{err}</p>}
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="mt-4 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.askPlaceholder} maxLength={1000} className="input" dir="auto" aria-label={t.ask} />
        <button className="btn btn-ink" disabled={busy || !q.trim()}>{t.askBtn}</button>
      </form>
    </aside>
  );
}
