import { normalize } from "./verify";

/** Rough token estimate, conservative for Arabic and English. */
export const estimateTokens = (chars: number) => Math.ceil(chars / 3.2);

/** Max document size we send whole for Q&A (cached); above this we retrieve pages. */
export const FULL_CONTEXT_TOKEN_BUDGET = 150_000;

/** BM25 page ranking for very long documents. Returns page numbers, best first. */
export function rankPages(pages: { pageNumber: number; text: string }[], query: string, k = 12): number[] {
  const docs = pages.map((p) => normalize(p.text).split(" ").filter(Boolean));
  const q = [...new Set(normalize(query).split(" ").filter((w) => w.length > 1))];
  const N = docs.length;
  const avgdl = docs.reduce((a, d) => a + d.length, 0) / Math.max(N, 1);
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
  const k1 = 1.4, b = 0.75;
  const scores = docs.map((d, i) => {
    const tf = new Map<string, number>();
    for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1);
    let s = 0;
    for (const term of q) {
      const f = tf.get(term) ?? 0;
      if (!f) continue;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avgdl)));
    }
    return { page: pages[i].pageNumber, s };
  });
  const ranked = scores.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.page);
  // always include page 1 for context (title, parties, dates)
  if (!ranked.includes(pages[0]?.pageNumber)) ranked.push(pages[0].pageNumber);
  return ranked;
}

/** Choose pages to send for a question, keeping neighbours for context, sorted in reading order. */
export function selectPagesForQuestion(pages: { pageNumber: number; text: string }[], query: string) {
  const total = pages.reduce((a, p) => a + p.text.length, 0);
  if (estimateTokens(total) <= FULL_CONTEXT_TOKEN_BUDGET) return { pages, mode: "full" as const };
  const top = rankPages(pages, query, 12);
  const want = new Set<number>();
  for (const p of top) [p - 1, p, p + 1].forEach((x) => want.add(x));
  let chosen = pages.filter((p) => want.has(p.pageNumber));
  while (estimateTokens(chosen.reduce((a, p) => a + p.text.length, 0)) > FULL_CONTEXT_TOKEN_BUDGET && chosen.length > 1) {
    const keep = new Set(top.slice(0, Math.max(1, Math.floor(chosen.length / 2))));
    chosen = chosen.filter((p) => keep.has(p.pageNumber));
  }
  return { pages: chosen, mode: "retrieved" as const };
}
