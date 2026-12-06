import { afterAll, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { sql } from "@/lib/db";

process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
const { POST } = await import("@/app/api/billing/webhook/route");
const stripe = new Stripe("sk_test_dummy");

const send = (payload: string, sig: string) =>
  POST(new Request("http://x/api/billing/webhook", { method: "POST", body: payload, headers: { "stripe-signature": sig } }));

afterAll(() => sql.end());

describe("stripe webhook", () => {
  const payload = JSON.stringify({ id: `evt_${Date.now()}`, object: "event", type: "customer.created", data: { object: {} } });
  it("rejects a bad signature", async () => {
    expect((await send(payload, "t=1,v1=bad")).status).toBe(400);
  });
  it("accepts a signed event once, then reports duplicates", async () => {
    const sig = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" });
    const a = await (await send(payload, sig)).json();
    const b = await (await send(payload, sig)).json();
    expect(a).toEqual({ received: true });
    expect(b).toEqual({ received: true, duplicate: true });
  });
});

describe("checkout confirmation", () => {
  it("ignores malformed session ids without calling Stripe", async () => {
    const { confirmCheckout } = await import("@/lib/billing");
    const user = { id: "00000000-0000-0000-0000-000000000000" } as Parameters<typeof confirmCheckout>[0];
    expect(await confirmCheckout(user, "{CHECKOUT_SESSION_ID}")).toBe(false);
    expect(await confirmCheckout(user, "cs_test_abc'; drop table users;--")).toBe(false);
  });
});
