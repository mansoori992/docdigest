"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import type { FormState } from "@/app/actions";

type Action = (s: FormState, f: FormData) => Promise<FormState>;
const errorText = (t: Dict["auth"], s: FormState) => (s?.error ? t.errors[s.error as keyof typeof t.errors] ?? t.errors.invalid : null);

export function ForgotForm({ t, action }: { t: Dict["auth"]; action: Action }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = errorText(t, state);
  return (
    <form action={formAction} className="card p-7 space-y-4">
      <h1 className="font-serif text-3xl">{t.forgotTitle}</h1>
      {state?.ok ? (
        <p role="status" className="bg-mark-soft p-3 rounded-lg text-sm font-semibold">{t.sentNotice}</p>
      ) : (
        <>
          <p className="text-sm text-ink-2">{t.forgotSub}</p>
          <label className="block">
            <span className="label">{t.email}</span>
            <input name="email" type="email" required autoComplete="email" className="input mt-1" dir="ltr" />
          </label>
          {err && <p role="alert" className="text-sm text-red">{err}</p>}
          <button className="btn btn-ink w-full" disabled={pending}>{pending ? "…" : t.sendLink}</button>
        </>
      )}
      <p className="text-sm text-ink-2 pt-2"><Link className="font-semibold underline" href="/login">{t.backToLogin}</Link></p>
    </form>
  );
}

export function ResetForm({ t, action, token }: { t: Dict["auth"]; action: Action; token: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = errorText(t, state);
  return (
    <form action={formAction} className="card p-7 space-y-4">
      <h1 className="font-serif text-3xl">{t.resetTitle}</h1>
      <input type="hidden" name="token" value={token} />
      <label className="block">
        <span className="label">{t.newPassword}</span>
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className="input mt-1" dir="ltr" />
        <span className="text-xs text-muted">{t.pwHint}</span>
      </label>
      {err && (
        <p role="alert" className="text-sm text-red">
          {err} {state?.error === "token" && <Link className="underline" href="/forgot">{t.sendLink}</Link>}
        </p>
      )}
      <button className="btn btn-ink w-full" disabled={pending}>{pending ? "…" : t.setPassword}</button>
    </form>
  );
}
