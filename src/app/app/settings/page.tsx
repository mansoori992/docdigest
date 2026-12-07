import Link from "next/link";
import type { Metadata } from "next";
import { getUser, requireUser } from "@/lib/auth";
import { confirmCheckout, listInvoices } from "@/lib/billing";
import { TEAM_SEATS } from "@/lib/plans";
import { canCreateTeam, getTeam, isTeamAdmin, listMembers, listPendingInvites, teamActive } from "@/lib/teams";
import { InstallApp } from "@/components/install-app";
import { CreateTeamForm, DeleteTeamForm, InviteForm } from "@/components/team-client";
import { cancelInviteAction, leaveTeamAction, removeMemberAction, setRoleAction } from "@/app/team-actions";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { effectivePlan } from "@/lib/plans";
import { LocaleSwitch } from "@/components/site";
import { DeleteAccount, ManageBillingButton } from "@/components/settings-client";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings({ searchParams }: PageProps<"/app/settings">) {
  let user = await requireUser();
  const { t, locale } = await getDict();
  const sp = await searchParams;
  if (sp.checkout === "success" && typeof sp.session_id === "string" && (await confirmCheckout(user, sp.session_id))) {
    user = (await getUser()) ?? user;
  }
  const plan = effectivePlan(user);
  const team = user.teamId ? await getTeam(user.teamId) : null;
  const [members, invites, invoices] = await Promise.all([
    team ? listMembers(team.id) : [],
    team && isTeamAdmin(user) ? listPendingInvites(team.id) : [],
    listInvoices(user),
  ]);
  const money = (n: number, c: string) =>
    new Intl.NumberFormat(locale === "ar" ? "ar-AE" : "en-AE", { style: "currency", currency: c.toUpperCase() }).format(n / 100);
  const dateFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", { dateStyle: "medium" });
  const d = user.currentPeriodEnd
    ? new Intl.DateTimeFormat(locale === "ar" ? "ar-AE" : "en-GB", { dateStyle: "medium" }).format(user.currentPeriodEnd)
    : null;
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 space-y-6">
      <h1 className="font-serif text-4xl">{t.settings.title}</h1>
      {sp.checkout === "success" && <p className="card p-4 bg-mark-soft font-semibold">{t.settings.checkoutSuccess}</p>}

      <section className="card p-6 space-y-3">
        <h2 className="label">{t.settings.plan}</h2>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-2xl font-semibold capitalize">{plan.id}</div>
            <div className="text-sm text-muted" dir="ltr">{user.email}</div>
            {plan.id !== "free" && d && (
              <div className="text-sm text-ink-2 mt-1">{fmt(user.cancelAtPeriodEnd ? t.settings.ends : t.settings.renews, { date: d })}</div>
            )}
            {user.planStatus === "past_due" && <div className="text-sm text-red mt-1">{t.settings.pastDue}</div>}
          </div>
          {user.stripeCustomerId ? (
            <ManageBillingButton label={t.settings.manage} />
          ) : plan.id !== "business" ? (
            <Link href="/pricing" className="btn btn-ink">{t.app.upgrade}</Link>
          ) : null}
        </div>
      </section>

      <section className="card p-6 space-y-4" id="team">
        <h2 className="label">{t.team.title}</h2>
        {team ? (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-2xl font-semibold">{team.name}</div>
              <div className="text-sm text-muted">{fmt(t.team.seats, { used: members.length + invites.length, total: TEAM_SEATS })}</div>
            </div>
            {!teamActive(user) && <p className="text-sm text-red">{t.team.inactive}</p>}
            <ul className="divide-y divide-line border-y border-line">
              {members.map((m) => (
                <li key={m.id} className="py-2.5 flex flex-wrap items-center gap-3 text-sm">
                  <span className="flex-1 min-w-0 truncate">
                    <span className="font-semibold">{m.name || m.email}</span>
                    {m.name && <span className="text-muted ms-2" dir="ltr">{m.email}</span>}
                  </span>
                  <span className="text-xs rounded-full bg-paper-2 px-2 py-0.5">{t.team.roles[(m.role ?? "member") as keyof typeof t.team.roles]}</span>
                  {user.teamRole === "owner" && m.role !== "owner" && (
                    <form action={setRoleAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} />
                      <button className="text-xs text-ink-2 underline">{m.role === "admin" ? t.team.makeMember : t.team.makeAdmin}</button>
                    </form>
                  )}
                  {isTeamAdmin(user) && m.id !== user.id && m.role !== "owner" && (user.teamRole === "owner" || m.role === "member") && (
                    <form action={removeMemberAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="text-xs text-red underline">{t.team.remove}</button>
                    </form>
                  )}
                </li>
              ))}
              {invites.map((i) => (
                <li key={i.id} className="py-2.5 flex items-center gap-3 text-sm text-muted">
                  <span className="flex-1 truncate" dir="ltr">{i.email}</span>
                  <span className="text-xs">{t.team.pending}</span>
                  <form action={cancelInviteAction}>
                    <input type="hidden" name="id" value={i.id} />
                    <button className="text-xs underline">{t.team.cancel}</button>
                  </form>
                </li>
              ))}
            </ul>
            {isTeamAdmin(user) && teamActive(user) && <InviteForm t={t.team} canMakeAdmin={user.teamRole === "owner"} />}
            {user.teamRole !== "owner" && (
              <form action={leaveTeamAction}>
                <button className="text-sm text-red underline">{t.team.leave}</button>
              </form>
            )}
            {user.teamRole === "owner" && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted">{t.team.deleteTitle}</summary>
                <p className="text-ink-2 my-2">{t.team.deleteSub}</p>
                <DeleteTeamForm t={t.team} />
              </details>
            )}
          </>
        ) : canCreateTeam(user) ? (
          <>
            <h3 className="font-semibold">{t.team.createTitle}</h3>
            <CreateTeamForm t={t.team} />
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-2">{t.team.upsell}</p>
            <Link href="/pricing" className="btn btn-sm btn-ghost">{t.team.upsellCta}</Link>
          </div>
        )}
      </section>

      {invoices.length > 0 && (
        <section className="card p-6 space-y-3">
          <h2 className="label">{t.invoices.title}</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="py-2">{dateFmt.format(i.date)}</td>
                  <td className="py-2 text-muted" dir="ltr">{i.number}</td>
                  <td className="py-2 tabular-nums">{money(i.total, i.currency)}</td>
                  <td className="py-2">{t.invoices.status[i.status as keyof typeof t.invoices.status] ?? i.status}</td>
                  <td className="py-2 text-end space-x-3 rtl:space-x-reverse">
                    {i.url && <a href={i.url} target="_blank" rel="noopener noreferrer" className="underline">{t.invoices.view}</a>}
                    {i.pdf && <a href={i.pdf} target="_blank" rel="noopener noreferrer" className="underline">{t.invoices.pdf}</a>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card p-6">
        <InstallApp t={t.install} />
      </section>

      <section className="card p-6 flex items-center justify-between">
        <h2 className="label">{t.settings.language}</h2>
        <LocaleSwitch back="/app/settings" />
      </section>

      <section className="card p-6 space-y-3 border-red/30">
        <h2 className="font-semibold text-red">{t.settings.danger}</h2>
        <p className="text-sm text-ink-2">{t.settings.dangerSub}</p>
        <DeleteAccount t={t.settings} />
      </section>
    </div>
  );
}
