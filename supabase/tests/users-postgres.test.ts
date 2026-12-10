import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import {
  createGateway,
  PostgresStore,
  PostgresUserStore,
  SqlActorResolver,
  type AuthAdmin,
  type Credentials,
} from "@okten/gateway";
import { DATABASE_URL, freshDatabase, ids } from "./db";
import { pgDatabase } from "./pg-database";

describe.skipIf(!DATABASE_URL)("Accounts on Postgres", () => {
  let pool: pg.Pool;
  let send: (type: string, payload: unknown, who: string, commandId?: string) => Promise<unknown>;
  const passwords = new Map<string, string>();

  beforeAll(async () => {
    pool = await freshDatabase("okten_users_test");
    const db = pgDatabase(pool);
    // Supabase Auth stand-in: rows in the shim's auth.users.
    const auth: AuthAdmin = {
      async createUser(email, password) {
        const id = randomUUID();
        const { rowCount } = await pool.query(
          "insert into auth.users (id, email) select $1, $2 where not exists (select 1 from auth.users where email = $2)",
          [id, email],
        );
        if (!rowCount) return null;
        passwords.set(id, password);
        return id;
      },
      async deleteUser(id) {
        await pool.query("delete from auth.users where id = $1", [id]);
      },
      async setPassword(id, password) {
        passwords.set(id, password);
      },
    };
    const clock = { now: () => new Date() };
    const handle = createGateway({
      store: new PostgresStore(db, clock),
      users: new PostgresUserStore(db, auth),
      actors: new SqlActorResolver(db),
      clock,
    });
    send = (type, payload, who, commandId = randomUUID()) =>
      handle({ commandId, type, payload, issuedAt: new Date().toISOString(), deviceId: "test" }, {
        kind: "session",
        userId: who,
      } satisfies Credentials);
  });

  afterAll(async () => {
    await pool?.end();
  });

  const dispatcher = {
    code: "car-9",
    fullName: "Carrier Nine",
    role: "dispatcher",
    stationId: null,
    carrierId: ids.carriers.a,
    phone: "0500000000",
    password: "long-enough",
  };

  it("creates the account and its profile, once per command id", async () => {
    const commandId = randomUUID();
    const first = (await send("CreateUser", dispatcher, ids.users.admin, commandId)) as {
      status: string;
      profileId: string;
    };
    expect(first.status).toBe("accepted");
    const again = await send("CreateUser", dispatcher, ids.users.admin, commandId);
    expect(again).toEqual(first);
    const { rows } = await pool.query(
      "select p.code, p.role::text, p.carrier_id, u.email from profiles p join auth.users u on u.id = p.id where p.id = $1",
      [first.profileId],
    );
    expect(rows).toEqual([
      { code: "CAR-9", role: "dispatcher", carrier_id: ids.carriers.a, email: "car-9@okten.local" },
    ]);
  });

  it("refuses a taken code without making an account", async () => {
    const before = await pool.query("select count(*)::int as n from auth.users");
    expect(
      await send("CreateUser", { ...dispatcher, code: "ADM-1" }, ids.users.admin),
    ).toMatchObject({ status: "refused", code: "code_taken" });
    const after = await pool.query("select count(*)::int as n from auth.users");
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("resets a password for Management only", async () => {
    expect(
      await send(
        "ResetPassword",
        { profileId: ids.users.st001, password: "fresh-password" },
        ids.users.admin,
      ),
    ).toMatchObject({ status: "accepted" });
    expect(passwords.get(ids.users.st001)).toBe("fresh-password");
    expect(
      await send(
        "ResetPassword",
        { profileId: ids.users.admin, password: "fresh-password" },
        ids.users.st001,
      ),
    ).toMatchObject({ status: "refused", code: "not_permitted" });
  });
});
