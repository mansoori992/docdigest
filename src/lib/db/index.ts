import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

function makeClient() {
  // Vercel's Neon integration names variables with a prefix (DATABASE_POSTGRES_URL etc.).
  const url = process.env.DATABASE_URL ?? process.env.DATABASE_POSTGRES_URL ?? process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    prepare: false, // compatible with poolers (Neon/PgBouncer)
    idle_timeout: 20,
  });
}

export const sql = globalForDb.sql ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

export const db = drizzle(sql, { schema });
export { schema };
