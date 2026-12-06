import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { getUser, isAdmin } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { logoutAction, setLocaleAction } from "@/app/actions";

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="5" y="3" width="20" height="26" rx="3" fill="var(--card)" stroke="var(--ink)" strokeWidth="2" />
      <rect x="9" y="9" width="12" height="2" rx="1" fill="var(--ink)" />
      <rect x="7.5" y="14" width="15" height="5" rx="1.5" fill="var(--mark)" />
      <rect x="9" y="15.5" width="10" height="2" rx="1" fill="var(--ink)" />
      <rect x="9" y="22" width="8" height="2" rx="1" fill="var(--ink)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-serif text-[1.2rem] font-semibold tracking-tight">
      <LogoMark />
      <span dir="ltr">{BRAND.name}</span>
    </span>
  );
}

export async function LocaleSwitch({ back = "/" }: { back?: string }) {
  const { locale } = await getDict();
  const next = locale === "ar" ? "en" : "ar";
  return (
    <form action={setLocaleAction}>
      <input type="hidden" name="locale" value={next} />
      <input type="hidden" name="back" value={back} />
      <button className="btn btn-sm btn-ghost" type="submit" aria-label="Switch language">
        {next === "ar" ? "العربية" : "English"}
      </button>
    </form>
  );
}

export async function SiteHeader({ back = "/" }: { back?: string }) {
  const [{ t }, user] = await Promise.all([getDict(), getUser()]);
  return (
    <header className="no-print border-b border-line/70 bg-paper/90 backdrop-blur sticky top-0 z-30">
      <div className="mx-auto max-w-6xl px-5 h-16 flex items-center justify-between gap-4">
        <Link href={user ? "/app" : "/"} aria-label={BRAND.name}>
          <Logo />
        </Link>
        <nav className="flex items-center gap-2 sm:gap-4 text-sm">
          {!user && (
            <>
              <Link href="/pricing" className="hidden sm:inline text-ink-2 hover:text-ink">{t.nav.pricing}</Link>
              <Link href="/business" className="hidden sm:inline text-ink-2 hover:text-ink">{t.nav.business}</Link>
            </>
          )}
          {user && (
            <>
              <Link href="/app" className="text-ink-2 hover:text-ink">{t.nav.app}</Link>
              <Link href="/app/settings" className="hidden sm:inline text-ink-2 hover:text-ink">{t.nav.settings}</Link>
              {isAdmin(user) && <Link href="/admin" className="hidden sm:inline text-ink-2 hover:text-ink">{t.nav.admin}</Link>}
            </>
          )}
          <LocaleSwitch back={back} />
          {user ? (
            <form action={logoutAction}>
              <button className="btn btn-sm btn-ghost" type="submit">{t.nav.logout}</button>
            </form>
          ) : (
            <>
              <Link href="/login" className="hidden sm:inline text-ink-2 hover:text-ink">{t.nav.login}</Link>
              <Link href="/signup" className="btn btn-sm btn-ink">{t.nav.signup}</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const { t, locale } = await getDict();
  return (
    <footer className="no-print border-t border-line mt-24">
      <div className="mx-auto max-w-6xl px-5 py-10 flex flex-col sm:flex-row gap-6 justify-between text-sm text-muted">
        <div className="space-y-2">
          <Logo />
          <p>{locale === "ar" ? BRAND.taglineAr : BRAND.tagline}</p>
        </div>
        <div className="flex gap-5 items-start">
          <Link href="/pricing" className="hover:text-ink">{t.nav.pricing}</Link>
          <Link href="/business" className="hover:text-ink">{t.nav.business}</Link>
          <Link href="/privacy" className="hover:text-ink">{t.footer.privacy}</Link>
          <Link href="/terms" className="hover:text-ink">{t.footer.terms}</Link>
          <a href={`mailto:${BRAND.supportEmail}`} className="hover:text-ink">{t.footer.contact}</a>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 pb-8 text-xs text-muted">© {new Date().getFullYear()} {BRAND.name}. {t.footer.rights}</div>
    </footer>
  );
}
