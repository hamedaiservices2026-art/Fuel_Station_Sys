import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const supabaseDir = join(here, "..");

/** Admin connection to a Postgres server; the tests create their own database on it. */
export const DATABASE_URL = process.env.DATABASE_URL;

/** Create a fresh database, apply the shim, every migration in order, and the seed. */
export async function freshDatabase(name: string): Promise<pg.Pool> {
  const admin = new pg.Client({ connectionString: DATABASE_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(DATABASE_URL as string);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 4 });
  const migrations = readdirSync(join(supabaseDir, "migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => join(supabaseDir, "migrations", f));
  for (const file of [
    join(here, "supabase-shim.sql"),
    ...migrations,
    join(supabaseDir, "seed.sql"),
  ]) {
    await pool.query(readFileSync(file, "utf8"));
  }
  return pool;
}

/** Run `fn` as a signed-in user (or anon when profileId is null), inside a rolled-back transaction. */
export async function as<T>(
  pool: pg.Pool,
  profileId: string | null,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${profileId ? "authenticated" : "anon"}`);
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [profileId ?? ""]);
    return await fn(client);
  } finally {
    await client.query("rollback");
    client.release();
  }
}

/** Seeded ids (supabase/seed.sql). */
export const ids = {
  org: "00000000-0000-0000-0000-000000000001",
  regions: {
    east: "00000000-0000-0000-0001-000000000001",
    central: "00000000-0000-0000-0001-000000000002",
  },
  terminal: "00000000-0000-0000-0002-000000000001",
  stations: {
    okt001: "00000000-0000-0000-0003-000000000001",
    okt002: "00000000-0000-0000-0003-000000000002",
    okt003: "00000000-0000-0000-0003-000000000003",
  },
  carriers: {
    a: "00000000-0000-0000-0004-000000000001",
    b: "00000000-0000-0000-0004-000000000002",
  },
  products: { p95: "00000000-0000-0000-0005-000000000095" },
  tanks: {
    okt001_95: "00000000-0000-0000-0006-000000000012",
    okt003_95: "00000000-0000-0000-0006-000000000032",
  },
  users: {
    admin: "00000000-0000-0000-0007-000000000001",
    msEast: "00000000-0000-0000-0007-000000000002",
    msCentral: "00000000-0000-0000-0007-000000000003",
    st001: "00000000-0000-0000-0007-000000000004",
    st002: "00000000-0000-0000-0007-000000000005",
    st003: "00000000-0000-0000-0007-000000000006",
    carA: "00000000-0000-0000-0007-000000000007",
    carB: "00000000-0000-0000-0007-000000000008",
    drvA1: "00000000-0000-0000-0007-000000000009",
    drvA2: "00000000-0000-0000-0007-000000000010",
    drvB1: "00000000-0000-0000-0007-000000000011",
  },
} as const;
