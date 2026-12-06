import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDict } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth";
import { signupAction } from "@/app/actions";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  if (await getUser()) redirect("/app");
  const { t } = await getDict();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  return <AuthForm mode="signup" t={t.auth} action={signupAction} next={next} />;
}
