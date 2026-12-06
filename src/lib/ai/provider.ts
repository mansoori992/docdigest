import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { sql } from "@/lib/db";
import { ApiError } from "@/lib/auth";
import { AnswerSchema, SummarySchema, type Answer, type Summary } from "./schemas";
import { QA_SYSTEM, SUMMARY_SYSTEM, langName, renderDocument, summaryUserPrompt } from "./prompts";
import { mockAnswer, mockSummary } from "./mock";

export type Page = { pageNumber: number; text: string };
export type Usage = { inputTokens: number; outputTokens: number; cacheRead: number; cacheWrite: number };
export type AiResult<T> = { data: T; usage: Usage; costMicros: number; model: string; latencyMs: number };

// USD per million tokens: [input, output, cacheRead]. Cache writes bill at 1.25x input.
const PRICES: Record<string, [number, number, number]> = {
  "claude-opus-5-5": [4, 20, 0.2],
  "claude-sonnet-5-5": [2, 10, 0.1],
  "claude-haiku-5-5": [0.1, 0.5, 0.01],
};

export const model = () => process.env.AI_MODEL || "claude-opus-5-5";

export function costMicros(m: string, u: Usage): number {
  const [i, o, cr] = PRICES[m] ?? PRICES["claude-opus-5-5"];
  const usd = (u.inputTokens * i + u.outputTokens * o + u.cacheRead * cr + u.cacheWrite * i * 1.25) / 1e6;
  return Math.round(usd * 1e6);
}

function mockEnabled() {
  return process.env.AI_PROVIDER === "mock" && process.env.VERCEL_ENV !== "production";
}

let client: Anthropic | null = null;
function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new ApiError(503, "ai_not_configured", "AI provider is not configured");
  client ??= new Anthropic({ maxRetries: 2, timeout: 280_000 });
  return client;
}

/** Global kill switch: stop calling the model once today's spend passes the budget. */
async function assertBudget() {
  const budget = Number(process.env.AI_DAILY_BUDGET_USD ?? "25");
  const rows = await sql`select cost_micros from ai_spend where day = current_date`;
  const spent = Number(rows[0]?.cost_micros ?? 0) / 1e6;
  if (spent >= budget) throw new ApiError(503, "ai_budget_reached", "Daily AI capacity reached, please try again later");
}

async function recordSpend(cost: number) {
  await sql`insert into ai_spend (day, cost_micros, requests) values (current_date, ${cost}, 1)
    on conflict (day) do update set cost_micros = ai_spend.cost_micros + ${cost}, requests = ai_spend.requests + 1`;
}

function usageOf(u: Anthropic.Beta.BetaUsage): Usage {
  return {
    inputTokens: u.input_tokens ?? 0,
    outputTokens: u.output_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
  };
}

function checkStop(stop: string | null) {
  if (stop === "refusal") throw new ApiError(422, "ai_refused", "The AI declined to process this content");
  if (stop === "max_tokens") throw new ApiError(502, "ai_truncated", "The AI response was cut off");
}

export async function summarize(args: {
  title: string;
  pages: Page[];
  totalPages: number;
  outputLanguage: string;
}): Promise<AiResult<Summary>> {
  const started = Date.now();
  if (mockEnabled()) {
    return { data: mockSummary(args), usage: { inputTokens: 0, outputTokens: 0, cacheRead: 0, cacheWrite: 0 }, costMicros: 0, model: "mock", latencyMs: Date.now() - started };
  }
  await assertBudget();
  const m = model();
  const emptyPages = args.pages.filter((p) => !p.text.trim()).map((p) => p.pageNumber);
  const res = await anthropic().beta.messages.parse({
    model: m,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(SummarySchema) },
    system: SUMMARY_SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: renderDocument(args.title, args.pages, args.totalPages), cache_control: { type: "ephemeral" } },
          { type: "text", text: summaryUserPrompt(args.outputLanguage, args.totalPages, emptyPages) },
        ],
      },
    ],
  });
  checkStop(res.stop_reason);
  if (!res.parsed_output) throw new ApiError(502, "ai_bad_output", "The AI returned an unexpected format");
  const usage = usageOf(res.usage);
  const cost = costMicros(m, usage);
  await recordSpend(cost);
  return { data: res.parsed_output, usage, costMicros: cost, model: res.model ?? m, latencyMs: Date.now() - started };
}

export async function answer(args: {
  title: string;
  pages: Page[];
  totalPages: number;
  question: string;
  history: { question: string; answer: string }[];
  outputLanguage: string;
}): Promise<AiResult<Answer>> {
  const started = Date.now();
  if (mockEnabled()) {
    return { data: mockAnswer(args), usage: { inputTokens: 0, outputTokens: 0, cacheRead: 0, cacheWrite: 0 }, costMicros: 0, model: "mock", latencyMs: Date.now() - started };
  }
  await assertBudget();
  const m = model();
  const history: Anthropic.Beta.BetaMessageParam[] = args.history.slice(-4).flatMap((h) => [
    { role: "user" as const, content: h.question },
    { role: "assistant" as const, content: h.answer },
  ]);
  const res = await anthropic().beta.messages.parse({
    model: m,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(AnswerSchema) },
    system: [
      { type: "text", text: QA_SYSTEM },
      // The document sits in the cached system prefix, so follow-up questions are cheap.
      { type: "text", text: renderDocument(args.title, args.pages, args.totalPages), cache_control: { type: "ephemeral" } },
    ],
    messages: [
      ...history,
      { role: "user", content: `Answer in ${langName(args.outputLanguage)}.\n\nQuestion: ${args.question}` },
    ],
  });
  checkStop(res.stop_reason);
  if (!res.parsed_output) throw new ApiError(502, "ai_bad_output", "The AI returned an unexpected format");
  const usage = usageOf(res.usage);
  const cost = costMicros(m, usage);
  await recordSpend(cost);
  return { data: res.parsed_output, usage, costMicros: cost, model: res.model ?? m, latencyMs: Date.now() - started };
}
