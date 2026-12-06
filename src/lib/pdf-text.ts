// Turns pdf.js text items into readable page text. Pure, so it runs in the
// browser and in tests. Handles PDFs that store Arabic glyph-by-glyph in visual
// (left-to-right) order, which is common for browser- and Word-exported files.

export type Item = { str: string; transform: number[]; width: number; height: number; hasEOL?: boolean };

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const ARABIC_G = new RegExp(ARABIC.source, "g");
const LTR_STRONG = /[A-Za-z0-9À-ɏ]/;
const PRESENTATION = /[ﭐ-﷿ﹰ-﻿ﬀ-ﬆ]+/g; // Arabic presentation forms + Latin ligatures

type Tok = { s: string; x: number; y: number; w: number; h: number };

function splitLines(items: Item[]): { toks: Tok[]; eol: boolean }[] {
  const lines: { toks: Tok[]; eol: boolean }[] = [];
  let cur: Tok[] = [];
  const flush = (eol: boolean) => {
    if (cur.length) lines.push({ toks: cur, eol });
    cur = [];
  };
  for (const it of items) {
    const t: Tok = { s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.height) || 10 };
    if (cur.length && t.s && Math.abs(t.y - cur[cur.length - 1].y) > Math.max(t.h, cur[cur.length - 1].h) * 0.5) flush(true);
    if (t.s) cur.push(t);
    if (it.hasEOL) flush(true);
  }
  flush(false);
  return lines;
}

function joinWithGaps(toks: Tok[]): string[] {
  const out: string[] = [];
  let prev: Tok | null = null;
  for (const t of toks) {
    if (prev) {
      const gap = Math.min(Math.abs(t.x - (prev.x + prev.w)), Math.abs(prev.x - (t.x + t.w)));
      const last = out[out.length - 1] ?? "";
      if (gap > t.h * 0.15 && !/\s$/.test(last) && !/^\s/.test(t.s)) out.push(" ");
    }
    out.push(t.s);
    prev = t;
  }
  return out;
}

/** Visual-order tokens of a right-to-left line -> logical order. */
function visualRtlToLogical(tokens: string[]): string {
  // Group into runs: LTR runs (Latin/digits, with inner spaces) keep their order.
  const runs: { ltr: boolean; toks: string[] }[] = [];
  for (let tok of tokens) {
    // Mixed items like ".2027" are in visual order; sentence punctuation belongs after the number.
    if (LTR_STRONG.test(tok) && !ARABIC.test(tok)) tok = tok.replace(/^([.,،؛:!?؟]+)(.+)$/, "$2$1");
    const ltr = LTR_STRONG.test(tok) && !ARABIC.test(tok);
    const neutral = !ltr && !ARABIC.test(tok);
    const last = runs[runs.length - 1];
    if (last && (last.ltr === ltr || (neutral && last.ltr))) last.toks.push(tok);
    else runs.push({ ltr, toks: [tok] });
  }
  // Trailing neutrals (spaces, punctuation) after an LTR run belong to the RTL flow.
  const fixed: { ltr: boolean; toks: string[] }[] = [];
  for (const r of runs) {
    const tail: string[] = [];
    if (r.ltr) while (r.toks.length > 1 && !LTR_STRONG.test(r.toks[r.toks.length - 1])) tail.unshift(r.toks.pop()!);
    fixed.push(r);
    if (tail.length) fixed.push({ ltr: false, toks: tail });
  }
  return fixed
    .reverse()
    .map((r) => (r.ltr ? r.toks.join("") : [...r.toks].reverse().join("")))
    .join("")
    .replace(/\s+/g, " ");
}

export function itemsToText(items: Item[]): string {
  const out: string[] = [];
  for (const line of splitLines(items)) {
    const raw = line.toks.map((t) => t.s).join("");
    const ar = (raw.match(ARABIC_G) ?? []).length;
    const lat = (raw.match(/[A-Za-z]/g) ?? []).length;
    let text: string;
    if (ar > lat) {
      // Detect glyph-per-item visual storage: many single-char items ordered by x.
      const sorted = [...line.toks].sort((a, b) => a.x - b.x);
      text = visualRtlToLogical(joinWithGaps(sorted));
    } else {
      text = joinWithGaps(line.toks).join("");
    }
    out.push(text.trim());
  }
  return out
    .join("\n")
    .replace(PRESENTATION, (m) => m.normalize("NFKC"))
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
