import { sql } from "@/lib/db";

/** Fixed-window limiter stored in Postgres. Returns true when the call is allowed. */
export async function rateLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  const rows = await sql`
    insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then now() else rate_limits.window_start end
    returning count`;
  return rows[0].count <= max;
}
