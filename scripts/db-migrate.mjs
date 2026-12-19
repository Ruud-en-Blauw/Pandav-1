// Apply migrations/NNN_*.sql (not *.down.sql) in order. Usage:
//   node --env-file=.env.local scripts/db-migrate.mjs
// Runs outside the build on purpose; every migration is idempotent.
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
await client.connect();
try {
  const files = readdirSync("migrations").filter((f) => /^\d+_.*\.sql$/.test(f) && !f.endsWith(".down.sql")).sort();
  for (const f of files) {
    await client.query(readFileSync(`migrations/${f}`, "utf8"));
    console.log(`applied ${f}`);
  }
} finally {
  await client.end();
}
