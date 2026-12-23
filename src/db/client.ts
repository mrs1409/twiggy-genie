import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/node-postgres";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import * as schema from "./schema";

// The same type covers Neon in the app and PGlite in tests.
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export function connect(url: string | undefined) {
  if (!url) throw new Error("DATABASE_URL is not set");
  const parsed = new URL(url);
  // Always check the server certificate. This is what pg does today for
  // "require", stated explicitly because pg plans to weaken that default.
  parsed.searchParams.set("sslmode", "verify-full");
  const pool = new Pool({ connectionString: parsed.toString(), max: 5 });
  // On Vercel, closes idle connections before a function is paused. Does nothing elsewhere.
  attachDatabasePool(pool);
  return { db: drizzle(pool, { schema }) as Db, close: () => pool.end() };
}

let cached: Db | undefined;

// Connects on first use, so `next build` does not need a database.
export function getDb(): Db {
  cached ??= connect(process.env.DATABASE_URL).db;
  return cached;
}
