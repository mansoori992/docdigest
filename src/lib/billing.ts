import "server-only";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db, schema, sql } from "@/lib/db";
import { ApiError, type User } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { PLANS, TEAM_SEATS } from "@/lib/plans";

let _stripe: Stripe | null = null;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new ApiError(503, "billing_not_configured", "Payments are not configured yet");
  _stripe ??= new Stripe(key);
  return _stripe;
}

export const billingConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY);
export const isTestMode = () => (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");

export { appUrl } from "@/lib/env";
import { appUrl } from "@/lib/env";

async function ensureCustomer(user: User): Promise<string> {
  if (user.stripeCustomerId) {
    // The stored customer can be missing after a key change (e.g. another Stripe sandbox).
    try {
      const existing = await stripe().customers.retrieve(user.stripeCustomerId);
      if (!existing.deleted) return existing.id;
    } catch (e) {
      if (!(e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "resource_missing")) throw e;
    }
  }
  const c = await stripe().customers.create({ email: user.email, name: user.name ?? undefined, metadata: { userId: user.id } });
  await db.update(schema.users).set({ stripeCustomerId: c.id }).where(eq(schema.users.id, user.id));
  return c.id;
}

export async function createCheckout(user: User, interval: "month" | "year", planId: "pro" | "business" = "pro"): Promise<string> {
  const plan = PLANS[planId];
  const name = planId === "business" ? `${BRAND.name} Business` : `${BRAND.name} Pro`;
  const description =
    planId === "business"
      ? `Team of up to ${TEAM_SEATS} people, shared folders, ${plan.documentsPerMonth} documents per person per month`
      : `${plan.documentsPerMonth} documents and ${plan.questionsPerMonth} questions per month`;
  const customer = await ensureCustomer(user);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: user.id,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "aed",
          unit_amount: interval === "year" ? plan.priceYearlyFils : plan.priceMonthlyFils,
          recurring: { interval },
          product_data: { name, description },
        },
      },
    ],
    subscription_data: { metadata: { userId: user.id, plan: planId } },
    metadata: { userId: user.id, plan: planId },
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    success_url: `${appUrl()}/app/settings?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/pricing?checkout=cancelled`,
  });
  if (!session.url) throw new ApiError(502, "checkout_failed");
  return session.url;
}

export async function createPortal(user: User): Promise<string> {
  if (!user.stripeCustomerId) throw new ApiError(400, "no_customer", "No billing account yet");
  const s = await stripe().billingPortal.sessions.create({ customer: user.stripeCustomerId, return_url: `${appUrl()}/app/settings` });
  return s.url;
}

function periodEnd(sub: Stripe.Subscription): Date | null {
  const ends = sub.items.data.map((i) => i.current_period_end).filter(Boolean) as number[];
  return ends.length ? new Date(Math.max(...ends) * 1000) : null;
}

/** Apply a subscription's state to the user record. Source of truth is Stripe. */
export async function syncSubscription(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = sub.metadata?.userId;
  const target = userId
    ? eq(schema.users.id, userId)
    : eq(schema.users.stripeCustomerId, customerId);
  const status = sub.status;
  const active = status === "active" || status === "trialing";
  const pastDue = status === "past_due" || status === "unpaid";
  const [current] = await db
    .select({ id: schema.users.id, subId: schema.users.stripeSubscriptionId })
    .from(schema.users)
    .where(target)
    .limit(1);
  if (!current) return;
  if (current.subId && current.subId !== sub.id) {
    // Another subscription than the one on record. An ending one is stale (e.g. Pro
    // replaced by Business) and must not downgrade the user.
    if (!active && !pastDue) return;
    // A new active one replaces the old: stop the old one so nobody pays twice.
    try {
      const old = await stripe().subscriptions.retrieve(current.subId);
      if (old.status !== "canceled") await stripe().subscriptions.cancel(current.subId, { prorate: true });
    } catch (e) {
      console.error(JSON.stringify({ level: "error", event: "cancel_old_subscription_failed", msg: e instanceof Error ? e.message : String(e) }));
    }
  }
  await db
    .update(schema.users)
    .set({
      plan: active || pastDue ? (sub.metadata?.plan === "business" ? "business" : "pro") : "free",
      planStatus: active ? "active" : pastDue ? "past_due" : "canceled",
      planInterval: sub.items.data[0]?.price?.recurring?.interval ?? null,
      currentPeriodEnd: periodEnd(sub),
      cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
      stripeCustomerId: customerId,
      stripeSubscriptionId: sub.id,
    })
    .where(eq(schema.users.id, current.id));
}

/**
 * Called on the checkout success page so the plan updates immediately,
 * even if the webhook is slow or misconfigured. Only applies the user's own session.
 */
export async function confirmCheckout(user: User, sessionId: string): Promise<boolean> {
  if (!billingConfigured() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  try {
    const s = await stripe().checkout.sessions.retrieve(sessionId);
    if (s.client_reference_id !== user.id || s.mode !== "subscription" || s.status !== "complete" || !s.subscription) return false;
    const subId = typeof s.subscription === "string" ? s.subscription : s.subscription.id;
    await syncSubscription(await stripe().subscriptions.retrieve(subId));
    return true;
  } catch (e) {
    console.error(JSON.stringify({ level: "error", event: "confirm_checkout_failed", msg: e instanceof Error ? e.message : String(e) }));
    return false;
  }
}

/** Returns false if this event was already processed (Stripe retries deliveries). */
export async function claimEvent(id: string, type: string): Promise<boolean> {
  const rows = await sql`insert into billing_events (id, type) values (${id}, ${type}) on conflict (id) do nothing returning id`;
  return rows.length > 0;
}

export async function handleStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      if (s.mode === "subscription" && s.subscription) {
        const subId = typeof s.subscription === "string" ? s.subscription : s.subscription.id;
        await syncSubscription(await stripe().subscriptions.retrieve(subId));
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      // Re-fetch so out-of-order deliveries still converge on the latest state.
      const sub = await stripe().subscriptions.retrieve(event.data.object.id);
      await syncSubscription(sub);
      break;
    }
    case "invoice.payment_failed": {
      const inv = event.data.object;
      const customerId = typeof inv.customer === "string" ? inv.customer : inv.customer?.id;
      if (customerId) await db.update(schema.users).set({ planStatus: "past_due" }).where(eq(schema.users.stripeCustomerId, customerId));
      break;
    }
    default:
      break;
  }
}

export type InvoiceRow = { id: string; number: string | null; date: Date; total: number; currency: string; status: string | null; url: string | null; pdf: string | null };

/** The user's recent Stripe invoices, newest first. Empty when billing isn't set up. */
export async function listInvoices(user: User): Promise<InvoiceRow[]> {
  if (!billingConfigured() || !user.stripeCustomerId) return [];
  try {
    const res = await stripe().invoices.list({ customer: user.stripeCustomerId, limit: 24 });
    return res.data
      .filter((i) => i.status !== "draft")
      .map((i) => ({
        id: i.id ?? "",
        number: i.number,
        date: new Date(i.created * 1000),
        total: i.total,
        currency: i.currency,
        status: i.status,
        url: i.hosted_invoice_url ?? null,
        pdf: i.invoice_pdf ?? null,
      }));
  } catch (e) {
    console.error(JSON.stringify({ level: "error", event: "list_invoices_failed", msg: e instanceof Error ? e.message : String(e) }));
    return [];
  }
}
