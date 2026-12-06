import { EXAMPLE } from "@/lib/example";
import type { Locale } from "@/lib/i18n/dict";

export function PageChip({ n, label = "p." }: { n: number; label?: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-line bg-paper px-1.5 py-0.5 text-[0.7rem] font-semibold text-ink-2 tabular-nums whitespace-nowrap">
      {label} {n}
    </span>
  );
}

export function ExampleBrief({ locale }: { locale: Locale }) {
  const e = EXAMPLE[locale];
  const ar = locale === "ar";
  const L = ar
    ? { ex: "مثال", kt: "أهم النقاط", act: "الإجراءات", owner: "المسؤول", due: "الموعد", q: "سؤال", p: "ص" }
    : { ex: "Example brief", kt: "Key takeaways", act: "Actions", owner: "Owner", due: "Due", q: "Question", p: "p." };
  return (
    <div className="card shadow-[0_30px_60px_-30px_rgba(21,23,28,0.35)] overflow-hidden text-[0.92rem]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 bg-paper-2/60">
        <span className="truncate text-muted text-xs" dir="ltr">{e.file} · {e.pages} pages</span>
        <span className="text-[0.7rem] font-semibold rounded-full bg-ink text-paper px-2 py-0.5">{L.ex}</span>
      </div>
      <div className="p-5 space-y-5">
        <div>
          <h3 className="font-serif text-lg leading-snug">{e.title}</h3>
          <p className="mt-2 text-ink-2 leading-relaxed">{e.overview}</p>
        </div>
        <div>
          <div className="label mb-2">{L.kt}</div>
          <ul className="space-y-2.5">
            {e.takeaways.map((k) => (
              <li key={k.page} className="flex gap-2.5 items-start">
                <span className="mt-2 h-1.5 w-1.5 rounded-full bg-ink shrink-0" />
                <span className="flex-1">
                  {k.text} <PageChip n={k.page} label={L.p} />
                  <span className="block mt-1 text-xs text-muted" dir="ltr">“<span className="bg-mark-soft">{k.quote}</span>”</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="label mb-2">{L.act}</div>
          <div className="divide-y divide-line border border-line rounded-xl">
            {e.actions.map((a) => (
              <div key={a.task} className="flex items-center gap-3 px-3 py-2 text-[0.85rem]">
                <span className="h-4 w-4 rounded border border-ink-2 shrink-0" />
                <span className="flex-1">{a.task}</span>
                <span className="hidden sm:inline text-muted text-xs">{a.due}</span>
                <PageChip n={a.page} label={L.p} />
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl bg-paper p-4 border border-line">
          <div className="text-xs text-muted mb-1">{L.q}</div>
          <div className="font-semibold">{e.question}</div>
          <p className="mt-2 text-ink-2">{e.answer}</p>
          <div className="mt-2 flex gap-1.5">{e.cites.map((c) => <PageChip key={c} n={c} label={L.p} />)}</div>
        </div>
      </div>
    </div>
  );
}
