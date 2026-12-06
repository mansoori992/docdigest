"use client";

import { useState } from "react";

export function LeadForm({ ar }: { ar: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const L = ar
    ? { name: "الاسم", email: "البريد الإلكتروني للعمل", company: "الشركة", size: "حجم الفريق", msg: "ما المستندات التي تقرؤونها؟", send: "أرسل", done: "شكراً! سنتواصل معك خلال يوم عمل.", err: "تعذر الإرسال. راسلنا عبر البريد." }
    : { name: "Name", email: "Work email", company: "Company", size: "Team size", msg: "What documents does your team read?", send: "Send", done: "Thanks! We'll get back to you within one business day.", err: "Couldn't send. Please email us instead." };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("busy");
    const f = new FormData(e.currentTarget);
    const r = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(f)) });
    setState(r.ok ? "done" : "error");
  }

  if (state === "done") return <p className="card p-6 font-semibold">{L.done}</p>;
  return (
    <form onSubmit={submit} className="card p-6 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">{L.name}</span><input name="name" required className="input mt-1" /></label>
        <label className="block"><span className="label">{L.email}</span><input name="email" type="email" required className="input mt-1" /></label>
        <label className="block"><span className="label">{L.company}</span><input name="company" className="input mt-1" /></label>
        <label className="block">
          <span className="label">{L.size}</span>
          <select name="teamSize" className="input mt-1">
            <option>1-5</option><option>6-20</option><option>21-100</option><option>100+</option>
          </select>
        </label>
      </div>
      <label className="block"><span className="label">{L.msg}</span><textarea name="message" rows={4} className="input mt-1" /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <button className="btn btn-ink" disabled={state === "busy"}>{state === "busy" ? "…" : L.send}</button>
      {state === "error" && <p className="text-sm text-red">{L.err}</p>}
    </form>
  );
}
