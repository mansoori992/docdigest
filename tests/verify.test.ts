import { describe, expect, it } from "vitest";
import { buildPageIndex, normalize, verifyEvidence } from "@/lib/ai/verify";
import { rankPages, selectPagesForQuestion } from "@/lib/ai/retrieval";

const pages = [
  { pageNumber: 1, text: "Northwind Freight operates 420 trucks across the UAE and Oman." },
  { pageNumber: 2, text: "Proposals are due by 5 February 2027 at 14:00 Gulf Standard Time.\nLate proposals will not be con-\nsidered." },
  { pageNumber: 3, text: "يجب على إدارة الموارد البشرية تعيين 25 موظفاً جديداً قبل 30 يونيو 2027." },
];
const idx = buildPageIndex(pages);

describe("evidence verification", () => {
  it("verifies an exact quote on the cited page", () => {
    expect(verifyEvidence(idx, [2], "Proposals are due by 5 February 2027")).toEqual({ pages: [2], verified: true });
  });
  it("re-points a quote cited on the wrong page", () => {
    expect(verifyEvidence(idx, [1], "Proposals are due by 5 February 2027")).toEqual({ pages: [2], verified: true });
  });
  it("drops pages that don't exist", () => {
    expect(verifyEvidence(idx, [2, 99], "Gulf Standard Time")).toEqual({ pages: [2], verified: true });
  });
  it("flags invented quotes", () => {
    expect(verifyEvidence(idx, [2], "Proposals may be submitted late with approval").verified).toBe(false);
  });
  it("tolerates curly quotes, case and hyphenated line breaks", () => {
    expect(verifyEvidence(idx, [2], "LATE PROPOSALS WILL NOT BE CONSIDERED").verified).toBe(true);
  });
  it("matches Arabic regardless of diacritics and alef forms", () => {
    expect(verifyEvidence(idx, [3], "يَجِبُ على ادارة الموارد البشرية").verified).toBe(true);
    expect(normalize("أإآ")).toBe("ااا");
  });
});

describe("retrieval", () => {
  it("ranks the page that contains the answer first", () => {
    expect(rankPages(pages, "when are proposals due?")[0]).toBe(2);
  });
  it("sends the whole document when it's small", () => {
    expect(selectPagesForQuestion(pages, "trucks").mode).toBe("full");
  });
  it("retrieves a subset for very long documents", () => {
    const big = Array.from({ length: 400 }, (_, i) => ({ pageNumber: i + 1, text: (i === 250 ? "The warranty period is 24 months. " : "") + "lorem ipsum dolor sit amet ".repeat(260) }));
    const r = selectPagesForQuestion(big, "warranty period");
    expect(r.mode).toBe("retrieved");
    expect(r.pages.map((p) => p.pageNumber)).toContain(251);
    expect(r.pages.length).toBeLessThan(60);
  });
});
