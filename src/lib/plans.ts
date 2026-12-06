export type PlanId = "free" | "pro" | "business";

export type Plan = {
  id: PlanId;
  documentsPerMonth: number;
  questionsPerMonth: number;
  maxPages: number;
  ocrPagesPerDocument: number; // scanned pages read with AI vision
  summariesPerDocument: number; // regenerations (e.g. other language)
  priceMonthlyFils: number; // AED * 100
  priceYearlyFils: number;
};

export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", documentsPerMonth: 3, questionsPerMonth: 20, maxPages: 30, ocrPagesPerDocument: 10, summariesPerDocument: 2, priceMonthlyFils: 0, priceYearlyFils: 0 },
  pro: { id: "pro", documentsPerMonth: 60, questionsPerMonth: 600, maxPages: 200, ocrPagesPerDocument: 100, summariesPerDocument: 4, priceMonthlyFils: 5900, priceYearlyFils: 59000 },
  business: { id: "business", documentsPerMonth: 400, questionsPerMonth: 5000, maxPages: 300, ocrPagesPerDocument: 300, summariesPerDocument: 6, priceMonthlyFils: 99900, priceYearlyFils: 999000 },
};

// Hard technical limits regardless of plan.
export const LIMITS = {
  maxFileBytes: 25 * 1024 * 1024,
  maxTotalChars: 900_000,
  maxPageChars: 20_000,
  minUsefulChars: 200,
  maxQuestionChars: 1000,
  maxOcrImageBytes: 3 * 1024 * 1024, // one rendered page, as JPEG
};

export function effectivePlan(user: { plan: string; planStatus: string; currentPeriodEnd: Date | null }): Plan {
  const id = (user.plan in PLANS ? user.plan : "free") as PlanId;
  if (id === "free") return PLANS.free;
  // Paid plans stay active while status is active/past_due (grace) and the period hasn't lapsed long ago.
  const graceMs = 3 * 24 * 3600 * 1000;
  const lapsed = user.currentPeriodEnd && user.currentPeriodEnd.getTime() + graceMs < Date.now();
  if (user.planStatus === "canceled" || lapsed) return PLANS.free;
  return PLANS[id];
}

export function currentPeriod(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function nextResetDate(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
}
