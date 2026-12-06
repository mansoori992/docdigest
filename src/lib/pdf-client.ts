"use client";

// Browser-side PDF text extraction. The file never leaves the user's device;
// only page-numbered text is sent to the server.

import { itemsToText, type Item } from "./pdf-text";

export type ExtractResult = { pages: string[]; byteSize: number };
export class PdfError extends Error {
  constructor(public code: "notPdf" | "tooBig" | "encrypted" | "corrupt") {
    super(code);
  }
}

const MAX_BYTES = 25 * 1024 * 1024;

export async function extractPdf(file: File, onProgress?: (done: number, total: number) => void): Promise<ExtractResult> {
  if (file.size > MAX_BYTES) throw new PdfError("tooBig");
  const buf = new Uint8Array(await file.arrayBuffer());
  // Check the %PDF- signature, not just the extension.
  const head = String.fromCharCode(...buf.slice(0, 1024));
  if (!head.includes("%PDF-")) throw new PdfError("notPdf");

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: buf, disableFontFace: true, useSystemFonts: false });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "PasswordException") throw new PdfError("encrypted");
    throw new PdfError("corrupt");
  }
  const pages: string[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(itemsToText(content.items.filter((it) => "str" in it) as Item[]));
      page.cleanup();
      onProgress?.(i, doc.numPages);
    }
  } finally {
    await task.destroy();
  }
  return { pages, byteSize: file.size };
}
