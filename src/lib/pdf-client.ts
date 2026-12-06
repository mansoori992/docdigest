"use client";

// Browser-side PDF text extraction. The file never leaves the user's device;
// only page-numbered text is sent to the server. Scanned pages (no text layer)
// are rendered to images one by one and sent for transcription, never stored.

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

/** A page with fewer characters than this is treated as scanned (image only). */
export const SCANNED_PAGE_CHARS = 30;
const OCR_MAX_SIDE = 1800;

/**
 * Renders the given pages (1-based) to JPEG, one at a time, for AI transcription.
 * Each image is handed to `onPage` and then released; nothing is kept.
 */
export async function renderPagesToJpeg(
  file: File,
  pageNumbers: number[],
  onPage: (pageNumber: number, base64Jpeg: string) => Promise<void>,
): Promise<void> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    for (const n of pageNumbers) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2.5, OCR_MAX_SIDE / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
      page.cleanup();
      canvas.width = canvas.height = 0;
      if (!blob) throw new PdfError("corrupt");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await onPage(n, btoa(bin));
    }
  } finally {
    await task.destroy();
  }
}
