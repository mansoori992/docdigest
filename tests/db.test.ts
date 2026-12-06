// Integration tests against the local Postgres in .env.local
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { db, schema, sql } from "@/lib/db";
import { eq } from "drizzle-orm";
import { getUsage, release, reserve } from "@/lib/usage";
import { claimEvent, syncSubscription } from "@/lib/billing";
import { rateLimit } from "@/lib/ratelimit";

let userId = "";
beforeAll(async () => {
  const [u] = await db.insert(schema.users).values({ email: `t${Date.now()}@example.com`, passwordHash: "x" }).returning();
  userId = u.id;
});
afterAll(async () => {
  await db.delete(schema.users).where(eq(schema.users.id, userId));
  await sql.end();
});

describe("quota reservation", () => {
  it("never overspends under concurrency", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => reserve(userId, "documents", 3)));
    expect(results.filter(Boolean)).toHaveLength(3);
    expect((await getUsage(userId)).documents).toBe(3);
  });
  it("release gives one back", async () => {
    await release(userId, "documents");
    expect((await getUsage(userId)).documents).toBe(2);
    expect(await reserve(userId, "documents", 3)).toBe(true);
    expect(await reserve(userId, "documents", 3)).toBe(false);
  });
});

describe("rate limit", () => {
  it("allows up to max per window", async () => {
    const key = `test:${Date.now()}`;
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await rateLimit(key, 3, 60));
    expect(r).toEqual([true, true, true, false]);
  });
});

describe("billing", () => {
  it("deduplicates webhook events", async () => {
    const id = `evt_test_${Date.now()}`;
    expect(await claimEvent(id, "x")).toBe(true);
    expect(await claimEvent(id, "x")).toBe(false);
  });

  const sub = (status: string, cancel = false) =>
    ({
      id: "sub_test_1",
      customer: "cus_test_1",
      status,
      cancel_at_period_end: cancel,
      metadata: { userId, plan: "pro" },
      items: { data: [{ current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400, price: { recurring: { interval: "month" } } }] },
    }) as unknown as Stripe.Subscription;

  it("activates, marks past due, and cancels", async () => {
    const get = async () => (await db.select().from(schema.users).where(eq(schema.users.id, userId)))[0];
    await syncSubscription(sub("active"));
    let u = await get();
    expect([u.plan, u.planStatus, u.planInterval, u.stripeCustomerId]).toEqual(["pro", "active", "month", "cus_test_1"]);
    await syncSubscription(sub("past_due"));
    expect((await get()).planStatus).toBe("past_due");
    await syncSubscription(sub("active", true));
    expect((await get()).cancelAtPeriodEnd).toBe(true);
    await syncSubscription(sub("canceled"));
    u = await get();
    expect([u.plan, u.planStatus]).toEqual(["free", "canceled"]);
  });
});
