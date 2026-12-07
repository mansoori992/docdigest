"use client";

import { useActionState, useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { resendVerificationAction } from "@/app/actions";
import {
  acceptInviteAction,
  createFolderAction,
  createTeamAction,
  deleteTeamAction,
  inviteAction,
  type TeamState,
} from "@/app/team-actions";

type TT = Dict["team"];
const errText = (t: TT, s: TeamState) => (s?.error ? ((t.errors as Record<string, string>)[s.error] ?? s.error) : null);

export function VerifyBanner({ t, email }: { t: Dict["verify"]; email: string }) {
  const [state, action, pending] = useActionState(resendVerificationAction, undefined);
  return (
    <div className="card p-4 bg-mark-soft flex flex-wrap items-center gap-3 justify-between" role="status">
      <p className="text-sm font-semibold">{t.banner.replace("{email}", email)}</p>
      {state?.ok ? (
        <span className="text-sm">{t.sent}</span>
      ) : (
        <form action={action}>
          <button className="btn btn-sm btn-ghost" disabled={pending}>{pending ? "…" : t.resend}</button>
          {state?.error && <span className="text-sm text-red ms-2">{state.error === "rate" ? "⏳" : "!"}</span>}
        </form>
      )}
    </div>
  );
}

export function CreateTeamForm({ t }: { t: TT }) {
  const [state, action, pending] = useActionState(createTeamAction, undefined);
  return (
    <form action={action} className="flex flex-wrap gap-2 items-end">
      <label className="flex-1 min-w-48 text-sm">
        {t.teamName}
        <input name="name" required maxLength={80} className="input mt-1" />
      </label>
      <button className="btn btn-ink" disabled={pending}>{t.create}</button>
      {errText(t, state) && <p className="w-full text-sm text-red">{errText(t, state)}</p>}
    </form>
  );
}

export function InviteForm({ t, canMakeAdmin }: { t: TT; canMakeAdmin: boolean }) {
  const [state, action, pending] = useActionState(inviteAction, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <form action={action} className="flex flex-wrap gap-2 items-end">
        <label className="flex-1 min-w-48 text-sm">
          {t.invite}
          <input name="email" type="email" required className="input mt-1" dir="ltr" />
        </label>
        {canMakeAdmin && (
          <label className="text-sm">
            {t.inviteRole}
            <select name="role" className="input mt-1 w-auto">
              <option value="member">{t.roles.member}</option>
              <option value="admin">{t.roles.admin}</option>
            </select>
          </label>
        )}
        <button className="btn btn-ink" disabled={pending}>{pending ? "…" : t.send}</button>
      </form>
      {errText(t, state) && <p className="text-sm text-red">{errText(t, state)}</p>}
      {state?.ok && (
        <div className="text-sm space-y-1">
          {state.sent && <p className="font-semibold">{t.inviteSent}</p>}
          <p className="text-ink-2">{t.inviteLink}</p>
          <div className="flex gap-2">
            <input readOnly value={state.link} className="input text-xs" dir="ltr" onFocus={(e) => e.target.select()} />
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => navigator.clipboard.writeText(state.link ?? "").then(() => setCopied(true))}
            >
              {copied ? "✓" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DeleteTeamForm({ t }: { t: TT }) {
  const [state, action, pending] = useActionState(deleteTeamAction, undefined);
  return (
    <form action={action} className="flex flex-wrap gap-2 items-center">
      <input name="confirm" placeholder="DELETE" className="input w-40" dir="ltr" aria-label="DELETE" />
      <button className="btn btn-ghost text-red" disabled={pending}>{t.deleteBtn}</button>
      {errText(t, state) && <p className="w-full text-sm text-red">{errText(t, state)}</p>}
    </form>
  );
}

export function JoinForm({ t, token }: { t: TT; token: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <button className="btn btn-ink w-full" disabled={pending}>{pending ? "…" : t.joinBtn}</button>
      {errText(t, state) && <p className="text-sm text-red">{errText(t, state)}</p>}
    </form>
  );
}

export function NewFolderForm({ t }: { t: Dict["app"] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createFolderAction, undefined);
  if (!open)
    return (
      <button className="text-sm text-ink-2 hover:text-ink px-3 py-1.5" onClick={() => setOpen(true)}>
        + {t.newFolder}
      </button>
    );
  return (
    <form action={action} className="flex gap-2 px-1">
      <input name="name" required maxLength={80} placeholder={t.folderName} className="input py-1 text-sm" autoFocus />
      <button className="btn btn-sm btn-ink" disabled={pending}>{t.create}</button>
      {state?.error && <span className="text-sm text-red">!</span>}
    </form>
  );
}

export function ConfirmButton({ label, confirm, className }: { label: string; confirm: string; className?: string }) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!window.confirm(confirm)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
