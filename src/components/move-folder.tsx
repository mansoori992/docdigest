"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = { id: string; folderId: string | null; folders: { id: string; name: string }[]; label: string; mine: string };

/** Moves a document into a team folder (shared) or back to the uploader's private list. */
export function MoveFolder({ id, folderId, folders, label, mine }: Props) {
  const router = useRouter();
  const [value, setValue] = useState(folderId ?? "");
  const [busy, setBusy] = useState(false);
  async function move(next: string) {
    setBusy(true);
    const r = await fetch(`/api/documents/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: next || null }),
    });
    setBusy(false);
    if (r.ok) {
      setValue(next);
      router.refresh();
    }
  }
  return (
    <label className="no-print flex items-center gap-2 text-sm">
      <span className="text-muted">{label}:</span>
      <select value={value} disabled={busy} onChange={(e) => move(e.target.value)} className="input py-1 !w-auto max-w-xs">
        <option value="">{mine}</option>
        {folders.map((f) => (
          <option key={f.id} value={f.id}>{f.name}</option>
        ))}
      </select>
    </label>
  );
}
