// Supabase Edge Function entry for the Command gateway (Deno). Everything it does is in src/,
// which is plain TypeScript tested with Vitest; this file only adapts HTTP, auth and the database.
import pg from "pg";
import {
  createGateway,
  PostgresJobLinkStore,
  PostgresShiftStore,
  PostgresStore,
  PostgresUserStore,
  SqlActorResolver,
  supabaseAuthAdmin,
  type Credentials,
  type SqlDatabase,
} from "./src/index.ts";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};

const pool = new pg.Pool({ connectionString: env("SUPABASE_DB_URL"), max: 3 });
const db: SqlDatabase = {
  query: (sql, params) => pool.query(sql, params),
  async transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const result = await fn({ query: (sql, params) => client.query(sql, params) });
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  },
};
const clock = { now: () => new Date() };
const store = new PostgresStore(db, clock);
const handle = createGateway({
  store,
  shifts: new PostgresShiftStore(db, store),
  jobLinks: new PostgresJobLinkStore(db),
  users: new PostgresUserStore(
    db,
    supabaseAuthAdmin(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")),
  ),
  actors: new SqlActorResolver(db),
  clock,
});

const cors = {
  "access-control-allow-origin": Deno.env.get("WEB_ORIGIN") ?? "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-job-link",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });

/** The caller: a Driver's Job link token, or a Supabase session checked with Supabase Auth. */
async function credentialsOf(req: Request): Promise<Credentials | null> {
  const link = req.headers.get("x-job-link");
  if (link) return { kind: "job_link", token: link };
  const jwt = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const res = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, {
    headers: { authorization: `Bearer ${jwt}`, apikey: env("SUPABASE_ANON_KEY") },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string };
  return user.id ? { kind: "session", userId: user.id } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ status: "refused", code: "method_not_allowed" }, 405);
  const credentials = await credentialsOf(req);
  if (!credentials)
    return json(
      { status: "refused", commandId: null, code: "unauthenticated", message: "Sign in again" },
      401,
    );
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(
      { status: "refused", commandId: null, code: "invalid_envelope", message: "Body is not JSON" },
      400,
    );
  }
  try {
    const outcome = await handle(body, credentials);
    return json(outcome, outcome.status === "accepted" ? 200 : 422);
  } catch (error) {
    console.error(error);
    return json(
      { status: "refused", commandId: null, code: "server_error", message: "Try again" },
      500,
    );
  }
});
