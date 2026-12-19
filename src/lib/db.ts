import "server-only";
import { Pool } from "pg";

let pool: Pool | undefined;

/**
 * Lazy Postgres pool (Neon pooled URL). Returns undefined when DATABASE_URL is
 * unset so builds and unit tests run without a database.
 */
export function getDb(): Pool | undefined {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  pool ??= new Pool({
    connectionString: url,
    max: 3,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10_000,
  });
  return pool;
}
