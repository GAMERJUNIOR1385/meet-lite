import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// Accepts either DATABASE_URL (Neon / Supabase / Render / local) or
// POSTGRES_URL (created automatically by Vercel Postgres).
// An empty value is tolerated so `next build` can collect page data on a
// machine without a database; queries simply fail until a real URL is set.
const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "";

if (!databaseUrl && process.env.NODE_ENV === "production") {
  console.warn(
    "[db] Neither DATABASE_URL nor POSTGRES_URL is set; set one before calling the API routes.",
  );
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl || undefined,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
