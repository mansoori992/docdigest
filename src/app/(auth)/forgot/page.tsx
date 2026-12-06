import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth";
import { requestResetAction } from "@/app/actions";
import { ForgotForm } from "@/components/reset-forms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default async function ForgotPage() {
  if (await getUser()) redirect("/app/settings");
  const { t } = await getDict();
  return <ForgotForm t={t.auth} action={requestResetAction} />;
}
