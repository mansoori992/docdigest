import { NextResponse } from "next/server";
import { claimEvent, handleStripeEvent, stripe } from "@/lib/billing";
import { sql } from "@/lib/db";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return NextResponse.json({ error: "not_configured" }, { status: 400 });
  const raw = await req.text();
  let event;
  try {
    event = await stripe().webhooks.constructEventAsync(raw, sig, secret);
  } catch {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }
  if (!(await claimEvent(event.id, event.type))) return NextResponse.json({ received: true, duplicate: true });
  try {
    await handleStripeEvent(event);
  } catch (err) {
    // Un-claim so Stripe's retry can process it again.
    await sql`delete from billing_events where id = ${event.id}`;
    console.error(JSON.stringify({ level: "error", event: "webhook_failed", type: event.type, msg: err instanceof Error ? err.message : String(err) }));
    return NextResponse.json({ error: "handler_failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
