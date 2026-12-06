import "server-only";
import { cookies, headers } from "next/headers";
import { DICTS, type Locale } from "./dict";

export const LOCALE_COOKIE = "dd_locale";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (c === "ar" || c === "en") return c;
  const al = (await headers()).get("accept-language") ?? "";
  return /^ar\b/i.test(al.trim()) ? "ar" : "en";
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: DICTS[locale], dir: locale === "ar" ? ("rtl" as const) : ("ltr" as const) };
}
