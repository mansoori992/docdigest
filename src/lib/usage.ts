import { sql } from "@/lib/db";
import { currentPeriod } from "@/lib/plans";

type Kind = "documents" | "questions";

/**
 * Atomically reserve one unit of quota. Returns true if reserved.
 * Single UPSERT with a guard, so concurrent requests can't overspend.
 */
export async function reserve(userId: string, kind: Kind, limit: number): Promise<boolean> {
  const period = currentPeriod();
  const col = kind === "documents" ? sql`documents` : sql`questions`;
  const rows = await sql`
    insert into usage (user_id, period, ${col}) values (${userId}, ${period}, 1)
    on conflict (user_id, period) do update set ${col} = usage.${col} + 1
    where usage.${col} < ${limit}
    returning ${col} as n`;
  return rows.length > 0 && limit > 0;
}

/** Give back a reservation after an eligible failure. */
export async function release(userId: string, kind: Kind): Promise<void> {
  const period = currentPeriod();
  const col = kind === "documents" ? sql`documents` : sql`questions`;
  await sql`update usage set ${col} = greatest(${col} - 1, 0) where user_id = ${userId} and period = ${period}`;
}

export async function getUsage(userId: string): Promise<{ documents: number; questions: number }> {
  const rows = await sql`select documents, questions from usage where user_id = ${userId} and period = ${currentPeriod()}`;
  return rows[0] ? { documents: rows[0].documents, questions: rows[0].questions } : { documents: 0, questions: 0 };
}
