// Development-only stand-in for the AI so the app can run without an API key.
// Never enabled in production (see provider.useMock). Output is clearly labelled.
import type { Answer, Summary } from "./schemas";
import { rankPages } from "./retrieval";

type Page = { pageNumber: number; text: string };

function sentences(pages: Page[]) {
  const out: { page: number; s: string }[] = [];
  for (const p of pages) {
    for (const s of p.text.split(/(?<=[.!?؟])\s+/)) {
      const t = s.replace(/\s+/g, " ").trim();
      if (t.split(" ").length >= 6 && t.length < 240) out.push({ page: p.pageNumber, s: t });
    }
  }
  return out;
}

const shortQuote = (s: string) => s.split(" ").slice(0, 14).join(" ");

export function mockSummary(args: { title: string; pages: Page[]; totalPages: number; outputLanguage: string }): Summary {
  const ss = sentences(args.pages);
  const pick = (n: number, offset = 0) => ss.filter((_, i) => i % Math.max(1, Math.floor(ss.length / n)) === offset).slice(0, n);
  const ar = args.outputLanguage === "ar";
  const tag = ar ? "[وضع تجريبي] " : "[Demo mode] ";
  const deadlineLike = ss.filter((x) => /\b(by|before|deadline|due|no later than)\b|\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(x.s)).slice(0, 4);
  const actionLike = ss.filter((x) => /\b(must|shall|should|will|required to|needs to)\b/i.test(x.s)).slice(0, 5);
  return {
    title: args.title,
    documentType: "Document",
    detectedLanguage: /[؀-ۿ]/.test(ss.map((x) => x.s).join(" ")) ? "ar" : "en",
    overview: tag + (ss.slice(0, 3).map((x) => x.s).join(" ") || "No readable sentences were found."),
    plainLanguage: tag + (ss.slice(0, 2).map((x) => x.s).join(" ") || ""),
    keyTakeaways: pick(6).map((x) => ({ text: x.s, pages: [x.page], quote: shortQuote(x.s) })),
    sections: args.pages.slice(0, 6).map((p) => ({ heading: `${ar ? "صفحة" : "Page"} ${p.pageNumber}`, summary: p.text.slice(0, 220), pages: [p.pageNumber] })),
    decisions: [],
    actions: actionLike.map((x) => ({ task: x.s, owner: null, due: null, pages: [x.page], quote: shortQuote(x.s) })),
    deadlines: deadlineLike.map((x) => ({ what: x.s, date: "as stated", pages: [x.page], quote: shortQuote(x.s) })),
    keyFigures: [],
    limitations: ["This summary was produced by the offline demo engine, not the AI model."],
    suggestedQuestions: ar
      ? ["ما الهدف الرئيسي من هذا المستند؟", "ما المواعيد النهائية المذكورة؟", "من المسؤول عن التنفيذ؟"]
      : ["What is the main purpose of this document?", "What deadlines are mentioned?", "Who is responsible for next steps?"],
  };
}

export function mockAnswer(args: { pages: Page[]; question: string; outputLanguage: string }): Answer {
  const top = rankPages(args.pages, args.question, 2).filter((p) => args.pages.some((x) => x.pageNumber === p));
  const page = args.pages.find((p) => p.pageNumber === top[0]);
  const s = page ? sentences([page])[0] : undefined;
  if (!s) return { found: false, answer: "[Demo mode] The document does not appear to answer this.", isInference: false, citations: [] };
  return {
    found: true,
    answer: `[Demo mode] The most relevant passage is on page ${s.page}: "${s.s}"`,
    isInference: false,
    citations: [{ page: s.page, quote: shortQuote(s.s) }],
  };
}
