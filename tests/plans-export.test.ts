import { describe, expect, it } from "vitest";
import { currentPeriod, effectivePlan, nextResetDate } from "@/lib/plans";
import { summaryToMarkdown } from "@/lib/export";
import { DICTS } from "@/lib/i18n/dict";

describe("plans", () => {
  const future = new Date(Date.now() + 10 * 86400_000);
  it("free users get the free plan", () => expect(effectivePlan({ plan: "free", planStatus: "active", currentPeriodEnd: null }).id).toBe("free"));
  it("active pro gets pro", () => expect(effectivePlan({ plan: "pro", planStatus: "active", currentPeriodEnd: future }).id).toBe("pro"));
  it("past_due keeps pro during grace", () => expect(effectivePlan({ plan: "pro", planStatus: "past_due", currentPeriodEnd: future }).id).toBe("pro"));
  it("canceled falls back to free", () => expect(effectivePlan({ plan: "pro", planStatus: "canceled", currentPeriodEnd: future }).id).toBe("free"));
  it("long-lapsed period falls back to free", () =>
    expect(effectivePlan({ plan: "pro", planStatus: "active", currentPeriodEnd: new Date(Date.now() - 10 * 86400_000) }).id).toBe("free"));
  it("periods are UTC months", () => {
    expect(currentPeriod(new Date("2027-01-31T23:30:00Z"))).toBe("2027-01");
    expect(nextResetDate(new Date("2027-12-15T00:00:00Z")).toISOString()).toBe("2028-01-01T00:00:00.000Z");
  });
});

describe("i18n", () => {
  it("Arabic dictionary has every English key", () => {
    const keys = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(DICTS.ar).sort()).toEqual(keys(DICTS.en).sort());
  });
});

describe("markdown export", () => {
  it("includes page refs, unverified flags and not-specified owners", () => {
    const md = summaryToMarkdown(
      {
        title: "RFP", documentType: "RFP", detectedLanguage: "en", overview: "Overview.", plainLanguage: "Simple.",
        keyTakeaways: [{ text: "Due 5 Feb", pages: [2], quote: "due", verified: true }],
        sections: [], decisions: [],
        actions: [{ task: "Submit questions", owner: null, due: "15 January 2027", pages: [2], quote: "x", verified: false }],
        deadlines: [], keyFigures: [], limitations: [], suggestedQuestions: [],
        coverage: { pagesProcessed: 5, totalPages: 5, pagesWithText: 5 },
      },
      { filename: "rfp.pdf", language: "en", brand: "DocDigest" },
    );
    expect(md).toContain("- Due 5 Feb _(p. 2)_");
    expect(md).toContain("Owner: not specified; Due: 15 January 2027 _(p. 2)_ ⚠︎ unverified");
  });
});
