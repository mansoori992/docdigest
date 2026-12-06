import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n/server";
import { resetPasswordAction } from "@/app/actions";
import { ResetForm } from "@/components/reset-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  if (!token) redirect("/forgot");
  const { t } = await getDict();
  return <ResetForm t={t.auth} action={resetPasswordAction} token={token} />;
}
