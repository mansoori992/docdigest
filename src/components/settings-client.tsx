"use client";

import { useActionState, useState } from "react";
import { deleteAccountAction } from "@/app/actions";
import type { Dict } from "@/lib/i18n/dict";

export function ManageBillingButton({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <button
        className="btn btn-ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await fetch("/api/billing/portal", { method: "POST" });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.url) window.location.href = j.url;
          else {
            setErr(j.message ?? "Unavailable");
            setBusy(false);
          }
        }}
      >
        {busy ? "…" : label}
      </button>
      {err && <p className="text-sm text-red mt-2">{err}</p>}
    </div>
  );
}

export function DeleteAccount({ t }: { t: Dict["settings"] }) {
  const [state, action, pending] = useActionState(deleteAccountAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="label">{t.dangerConfirm}</span>
        <input name="confirm" className="input mt-1 max-w-xs" dir="ltr" autoComplete="off" />
      </label>
      {state?.error && <p className="text-sm text-red">{t.dangerConfirm}</p>}
      <button className="btn bg-red text-white" disabled={pending}>{pending ? "…" : t.deleteBtn}</button>
    </form>
  );
}
