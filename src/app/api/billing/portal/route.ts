import { authed } from "@/lib/api";
import { createPortal } from "@/lib/billing";

export const POST = authed(async ({ user }) => ({ url: await createPortal(user) }));
