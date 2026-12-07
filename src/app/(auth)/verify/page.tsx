import Link from "next/link";
import type { Metadata } from "next";
import { getUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { consumeVerification } from "@/lib/verify";

export const metadata: Metadata = { title: "Confirm email", robots: { index: false }, referrer: "no-referrer" };

export default async function VerifyPage({ searchParams }: PageProps<"/verify">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const { t } = await getDict();
  // Mail scanners sometimes open links first; if the signed-in user is already confirmed, say so.
  const ok = (await consumeVerification(token)) || Boolean((await getUser())?.emailVerifiedAt);
  return (
    <div className="card p-8 text-center space-y-3">
      <h1 className="font-serif text-3xl">{ok ? t.verify.title : t.verify.badTitle}</h1>
      <p className="text-ink-2">{ok ? t.verify.sub : t.verify.badSub}</p>
      <Link href="/app" className="btn btn-ink mt-2 inline-flex">{t.verify.go}</Link>
    </div>
  );
}
