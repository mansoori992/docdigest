import type { StoredAnswer, StoredSummary } from "@/lib/ai/schemas";

const p = (pages: number[], ar: boolean) => (pages.length ? ` _(${ar ? "ص" : "p."} ${pages.join(", ")})_` : "");
const mark = (v: boolean, ar: boolean) => (v ? "" : ar ? " ⚠︎ غير موثّق" : " ⚠︎ unverified");

export function summaryToMarkdown(
  s: StoredSummary,
  meta: { filename: string; language: string; brand: string },
  qa: { question: string; answer: StoredAnswer | null }[] = [],
): string {
  const ar = meta.language === "ar";
  const L = ar
    ? { ov: "نظرة عامة", plain: "بلغة مبسطة", kt: "أهم النقاط", sec: "الأقسام", dec: "القرارات", act: "الإجراءات", dl: "المواعيد النهائية", fig: "أرقام رئيسية", lim: "ملاحظات وقيود", qa: "أسئلة وأجوبة", owner: "المسؤول", due: "الموعد", ns: "غير محدد", src: "المصدر" }
    : { ov: "Overview", plain: "In plain language", kt: "Key takeaways", sec: "Sections", dec: "Decisions", act: "Actions", dl: "Deadlines", fig: "Key figures", lim: "Limitations", qa: "Questions & answers", owner: "Owner", due: "Due", ns: "not specified", src: "Source" };
  const out: string[] = [];
  out.push(`# ${s.title}`, "", `${L.src}: ${meta.filename} · ${s.coverage.totalPages} pages · ${meta.brand}`, "");
  out.push(`## ${L.ov}`, s.overview, "", `## ${L.plain}`, s.plainLanguage, "");
  if (s.keyTakeaways.length) out.push(`## ${L.kt}`, ...s.keyTakeaways.map((k) => `- ${k.text}${p(k.pages, ar)}${mark(k.verified, ar)}`), "");
  if (s.sections.length) out.push(`## ${L.sec}`, ...s.sections.map((x) => `- **${x.heading}**${p(x.pages, ar)}: ${x.summary}`), "");
  if (s.decisions.length) out.push(`## ${L.dec}`, ...s.decisions.map((d) => `- ${d.text}${p(d.pages, ar)}${mark(d.verified, ar)}`), "");
  if (s.actions.length)
    out.push(`## ${L.act}`, ...s.actions.map((a) => `- [ ] ${a.task} — ${L.owner}: ${a.owner ?? L.ns}; ${L.due}: ${a.due ?? L.ns}${p(a.pages, ar)}${mark(a.verified, ar)}`), "");
  if (s.deadlines.length) out.push(`## ${L.dl}`, ...s.deadlines.map((d) => `- **${d.date}**: ${d.what}${p(d.pages, ar)}${mark(d.verified, ar)}`), "");
  if (s.keyFigures.length) out.push(`## ${L.fig}`, ...s.keyFigures.map((f) => `- ${f.label}: **${f.value}**${p(f.pages, ar)}${mark(f.verified, ar)}`), "");
  if (s.limitations.length) out.push(`## ${L.lim}`, ...s.limitations.map((l) => `- ${l}`), "");
  const answered = qa.filter((q) => q.answer);
  if (answered.length) {
    out.push(`## ${L.qa}`);
    for (const q of answered) {
      out.push(`**Q: ${q.question}**`, "", q.answer!.answer, "");
      const cites = q.answer!.citations.map((c) => `p. ${c.page}: “${c.quote}”${mark(c.verified, ar)}`);
      if (cites.length) out.push(...cites.map((c) => `> ${c}`), "");
    }
  }
  return out.join("\n");
}
