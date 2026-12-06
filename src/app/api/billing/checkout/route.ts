import { z } from "zod";
import { authed } from "@/lib/api";
import { ApiError } from "@/lib/auth";
import { createCheckout } from "@/lib/billing";
import { effectivePlan } from "@/lib/plans";

const Body = z.object({ interval: z.enum(["month", "year"]).default("month") });

export const POST = authed(async ({ req, user }) => {
  const { interval } = Body.parse(await req.json().catch(() => ({})));
  if (effectivePlan(user).id !== "free") throw new ApiError(409, "already_subscribed", "You already have an active plan");
  return { url: await createCheckout(user, interval) };
});
