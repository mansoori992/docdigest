import { z } from "zod";
import { authed } from "@/lib/api";
import { ApiError } from "@/lib/auth";
import { createCheckout } from "@/lib/billing";
import { effectivePlan } from "@/lib/plans";

const Body = z.object({ interval: z.enum(["month", "year"]).default("month"), plan: z.enum(["pro", "business"]).default("pro") });

export const POST = authed(async ({ req, user }) => {
  const { interval, plan } = Body.parse(await req.json().catch(() => ({})));
  const own = effectivePlan({ ...user, teamPlan: undefined }).id;
  // Free can buy either plan; Pro can move up to Business (the Pro subscription is then stopped).
  if (own === "business" || (own === "pro" && plan === "pro")) throw new ApiError(409, "already_subscribed", "You already have this plan");
  if (user.teamId && user.teamRole !== "owner") throw new ApiError(409, "in_team", "You're already covered by your team's plan");
  return { url: await createCheckout(user, interval, plan) };
});
