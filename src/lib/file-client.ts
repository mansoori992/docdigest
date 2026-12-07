"use client";

// Browser-side reading of Word files and photos. Like PDFs, the original file
// never leaves the device: Word text is extracted here, and photos are resized
// to JPEG one at a time and sent only for transcription, never stored.

export class FileError extends Error {
  constructor(public code: "notPdf" | "tooBig" | "docxBad") {
    super(code);
  }
}

const MAX_BYTES = 25 * 1024 * 1024;
/** Word files have no pages, so text is cut into numbered sections of about this size. */
export const DOCX_SECTION_CHARS = 2500;
const IMAGE_MAX_SIDE = 1800;

export type Kind = "pdf" | "docx" | "image";

export function kindOf(file: File): Kind | null {
  const n = file.name.toLowerCase();
  if (n.endsWith(".pdf") || file.type === "application/pdf") return "pdf";
  if (n.endsWith(".docx") || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/.test(n)) return "image";
  return null;
}

/** Splits text into sections at paragraph boundaries. Long paragraphs are cut at sentence ends. */
export function splitSections(text: string, size = DOCX_SECTION_CHARS): string[] {
  const paras = text.replace(/\r/g, "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = "";
  };
  for (let p of paras) {
    while (p.length > size) {
      const cut = Math.max(p.lastIndexOf(". ", size), p.lastIndexOf("۔ ", size), p.lastIndexOf("، ", size), Math.floor(size * 0.6));
      if (cur) push();
      out.push(p.slice(0, cut + 1).trim());
      p = p.slice(cut + 1).trim();
    }
    if (cur && cur.length + p.length + 2 > size) push();
    cur = cur ? `${cur}\n\n${p}` : p;
  }
  push();
  return out;
}

export async function extractDocx(file: File): Promise<{ pages: string[]; byteSize: number }> {
  if (file.size > MAX_BYTES) throw new FileError("tooBig");
  const buf = await file.arrayBuffer();
  // A .docx is a zip archive: check the PK signature, not just the extension.
  const sig = new Uint8Array(buf.slice(0, 2));
  if (sig[0] !== 0x50 || sig[1] !== 0x4b) throw new FileError("docxBad");
  let text: string;
  try {
    const mammoth = await import("mammoth");
    text = (await mammoth.extractRawText({ arrayBuffer: buf })).value;
  } catch {
    throw new FileError("docxBad");
  }
  return { pages: splitSections(text), byteSize: file.size };
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Resizes one photo to a JPEG (white background, longest side 1800px) for transcription. */
export async function imageToJpeg(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new FileError("tooBig");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new FileError("notPdf");
  }
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
  canvas.width = canvas.height = 0;
  if (!blob) throw new FileError("notPdf");
  return toBase64(blob);
}
