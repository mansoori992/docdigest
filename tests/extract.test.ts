import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { itemsToText, type Item } from "@/lib/pdf-text";

const flat = (s: string) => s.replace(/\s+/g, " ");

async function extract(path: string) {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(path)) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    pages.push(flat(itemsToText(c.items.filter((x) => "str" in x) as Item[])));
  }
  return pages;
}

describe("pdf text extraction", () => {
  it("extracts English pages with page boundaries and no split ligatures", async () => {
    const pages = await extract("tests/fixtures/rfp-en.pdf");
    expect(pages).toHaveLength(5);
    expect(pages[1]).toContain("Clarification questions must be submitted by email no later than 15 January 2027.");
    expect(pages[3]).toContain("A delay penalty of 1 percent");
  });

  it("restores logical order for visually stored Arabic", async () => {
    const pages = await extract("tests/fixtures/report-ar.pdf");
    expect(pages).toHaveLength(3);
    expect(pages[0]).toContain("تقرير الأداء السنوي لعام 2026");
    expect(pages[0]).toContain("48 مليون درهم");
    expect(pages[1]).toContain("قبل 30 يونيو 2027");
  });
});
