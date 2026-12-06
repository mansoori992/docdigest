"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import type { FormState } from "@/app/actions";

type Props = {
  mode: "login" | "signup";
  t: Dict["auth"];
  action: (s: FormState, f: FormData) => Promise<FormState>;
  next?: string;
};

export function AuthForm({ mode, t, action, next }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.error ? t.errors[state.error as keyof typeof t.errors] ?? t.errors.invalid : null;
  return (
    <form action={formAction} className="card p-7 space-y-4">
      <h1 className="font-serif text-3xl">{mode === "login" ? t.loginTitle : t.signupTitle}</h1>
      {next && <input type="hidden" name="next" value={next} />}
      {mode === "signup" && (
        <label className="block">
          <span className="label">{t.name}</span>
          <input name="name" autoComplete="name" className="input mt-1" />
        </label>
      )}
      <label className="block">
        <span className="label">{t.email}</span>
        <input name="email" type="email" required autoComplete="email" className="input mt-1" dir="ltr" />
      </label>
      <label className="block">
        <span className="label">{t.password}</span>
        <input
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          className="input mt-1"
          dir="ltr"
        />
        {mode === "signup" && <span className="text-xs text-muted">{t.pwHint}</span>}
      </label>
      {mode === "login" && (
        <p className="text-sm -mt-2"><Link className="underline text-ink-2" href="/forgot">{t.forgot}</Link></p>
      )}
      {err && <p role="alert" className="text-sm text-red">{err}</p>}
      <button className="btn btn-ink w-full" disabled={pending}>{pending ? "…" : mode === "login" ? t.login : t.signup}</button>
      {mode === "signup" && (
        <p className="text-xs text-muted">
          {t.agree.split(/(Terms|Privacy Policy|الشروط|سياسة الخصوصية)/).map((part, i) =>
            /^(Terms|الشروط)$/.test(part) ? <Link key={i} className="underline" href="/terms">{part}</Link>
            : /^(Privacy Policy|سياسة الخصوصية)$/.test(part) ? <Link key={i} className="underline" href="/privacy">{part}</Link>
            : part,
          )}
        </p>
      )}
      <p className="text-sm text-ink-2 pt-2">
        {mode === "login" ? (
          <>{t.noAccount} <Link className="font-semibold underline" href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`}>{t.signup}</Link></>
        ) : (
          <>{t.haveAccount} <Link className="font-semibold underline" href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`}>{t.login}</Link></>
        )}
      </p>
    </form>
  );
}
