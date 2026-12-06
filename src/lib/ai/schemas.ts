import { z } from "zod";

const pages = z.array(z.number().int()).describe("1-based page numbers that support this item");
const quote = z
  .string()
  .describe("A short verbatim excerpt (max ~25 words) copied exactly from the cited page that supports this item");

export const SummarySchema = z.object({
  title: z.string().describe("The document's real title, or a short descriptive title if none is present"),
  documentType: z.string().describe("e.g. Research paper, Contract, Meeting minutes, RFP, Report"),
  detectedLanguage: z.enum(["en", "ar", "mixed", "other"]),
  overview: z.string().describe("3-5 sentence executive overview"),
  plainLanguage: z
    .string()
    .describe("The same content explained simply for a non-expert, short paragraphs, no new facts"),
  keyTakeaways: z.array(z.object({ text: z.string(), pages, quote })),
  sections: z.array(z.object({ heading: z.string(), summary: z.string(), pages })),
  decisions: z.array(z.object({ text: z.string(), pages, quote })),
  actions: z.array(
    z.object({
      task: z.string(),
      owner: z.string().nullable().describe("Only if explicitly named in the document, else null"),
      due: z.string().nullable().describe("Due date exactly as written in the document, else null"),
      pages,
      quote,
    }),
  ),
  deadlines: z.array(z.object({ what: z.string(), date: z.string().describe("Exactly as written"), pages, quote })),
  keyFigures: z.array(z.object({ label: z.string(), value: z.string(), pages, quote })),
  limitations: z.array(z.string()).describe("Unreadable, missing, ambiguous or incomplete content worth flagging"),
  suggestedQuestions: z.array(z.string()).describe("3-5 useful follow-up questions a reader could ask"),
});
export type Summary = z.infer<typeof SummarySchema>;

export const AnswerSchema = z.object({
  found: z.boolean().describe("false when the document does not contain enough evidence to answer"),
  answer: z.string(),
  isInference: z.boolean().describe("true when the answer is a reasonable inference rather than stated directly"),
  citations: z.array(z.object({ page: z.number().int(), quote: z.string() })),
});
export type Answer = z.infer<typeof AnswerSchema>;

// Stored shapes (after server-side verification)
export type Verified<T> = T & { verified: boolean };
export type StoredSummary = Omit<Summary, "keyTakeaways" | "decisions" | "actions" | "deadlines" | "keyFigures"> & {
  keyTakeaways: Verified<Summary["keyTakeaways"][number]>[];
  decisions: Verified<Summary["decisions"][number]>[];
  actions: Verified<Summary["actions"][number]>[];
  deadlines: Verified<Summary["deadlines"][number]>[];
  keyFigures: Verified<Summary["keyFigures"][number]>[];
  coverage: { pagesProcessed: number; totalPages: number; pagesWithText: number };
};
export type StoredAnswer = Omit<Answer, "citations"> & {
  citations: { page: number; quote: string; verified: boolean }[];
};
