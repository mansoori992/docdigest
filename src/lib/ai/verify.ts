/**
 * Evidence verification: every quote the model returns is checked against the
 * actual extracted page text. Page numbers that don't exist are dropped; quotes
 * found on a different page are re-pointed; anything unsupported is marked unverified.
 */

const ARABIC_DIACRITICS = /[ً-ٰٟۖ-ۭـ]/g; // harakat + tatweel

export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[‘’‚‛`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/-\s*\n\s*/g, "") // hyphenated line breaks
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const squash = (s: string) => s.replace(/\s+/g, "");

export type PageIndex = { count: number; norm: Map<number, string>; squashed: Map<number, string> };

export function buildPageIndex(pages: { pageNumber: number; text: string }[]): PageIndex {
  const norm = new Map<number, string>();
  const squashed = new Map<number, string>();
  for (const p of pages) {
    const n = normalize(p.text);
    norm.set(p.pageNumber, n);
    squashed.set(p.pageNumber, squash(n));
  }
  return { count: pages.length, norm, squashed };
}

function quoteOnPage(idx: PageIndex, page: number, q: string): boolean {
  const n = idx.norm.get(page);
  if (!n || !q) return false;
  if (n.includes(q)) return true;
  // pdf text often loses or adds spaces; compare without whitespace
  if (q.length >= 12 && idx.squashed.get(page)!.includes(squash(q))) return true;
  // tolerate light paraphrase on long quotes: 90% of words, in order-insensitive set
  const words = q.split(" ").filter((w) => w.length > 1);
  if (words.length >= 6) {
    const pageWords = new Set(n.split(" "));
    const hit = words.filter((w) => pageWords.has(w)).length;
    return hit / words.length >= 0.9;
  }
  return false;
}

/** Returns corrected pages and whether the quote is supported. */
export function verifyEvidence(idx: PageIndex, pages: number[], quote: string): { pages: number[]; verified: boolean } {
  const valid = [...new Set(pages)].filter((p) => Number.isInteger(p) && idx.norm.has(p)).sort((a, b) => a - b);
  const q = normalize(quote ?? "");
  if (!q) return { pages: valid, verified: false };
  const onCited = valid.filter((p) => quoteOnPage(idx, p, q));
  if (onCited.length) return { pages: valid, verified: true };
  // search everywhere; re-point if found elsewhere
  for (const p of idx.norm.keys()) {
    if (quoteOnPage(idx, p, q)) return { pages: [p], verified: true };
  }
  return { pages: valid, verified: false };
}
