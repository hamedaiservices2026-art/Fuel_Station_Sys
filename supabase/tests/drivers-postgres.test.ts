import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import {
  createGateway,
  hashToken,
  PostgresJobLinkStore,
  PostgresStore,
  PostgresUserStore,
  SqlActorResolver,
  type AuthAdmin,
  type Credentials,
} from "@okten/gateway";
import { as, DATABASE_URL, freshDatabase, ids } from "./db";
import { pgDatabase } from "./pg-database";

/** Driver accounts (release 2) against the real schema, row-level security and gateway. */
describe.skipIf(!DATABASE_URL)("Driver accounts on Postgres", () => {
  let pool: pg.Pool;
  let send: (type: string, payload: unknown, who: Credentials) => Promise<unknown>;
  const now = new Date("2026-12-09T08:00:00+03:00");
  const session = (userId: string): Credentials => ({ kind: "session", userId });
  const ok = { status: "accepted" };

  beforeAll(async () => {
    pool = await freshDatabase("okten_drivers_test");
    const db = pgDatabase(pool);
    const auth: AuthAdmin = {
      async createUser(email) {
        const id = randomUUID();
        await pool.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
        return id;
      },
      async deleteUser(id) {
        await pool.query("delete from auth.users where id = $1", [id]);
      },
      async setPassword() {},
    };
    const clock = { now: () => now };
    const handle = createGateway({
      store: new PostgresStore(db, clock),
      jobLinks: new PostgresJobLinkStore(db),
      users: new PostgresUserStore(db, auth),
      actors: new SqlActorResolver(db),
      clock,
    });
    send = (type, payload, who) =>
      handle(
        { commandId: randomUUID(), type, payload, issuedAt: now.toISOString(), deviceId: "test" },
        who,
      );
  });

  afterAll(async () => {
    await pool?.end();
  });

  /** A request at OKT-001 booked onto carrier A. */
  async function booked(): Promise<string> {
    const requestId = randomUUID();
    await send(
      "RaiseRequests",
      {
        stationId: ids.stations.okt001,
        neededBy: null,
        notes: null,
        lines: [
          {
            productId: ids.products.p95,
            litresPerLoad: 10_000,
            currentBalance: 1_000,
            requestIds: [requestId],
          },
        ],
      },
      session(ids.users.st001),
    );
    await send("Take", { requestId }, session(ids.users.msEast));
    await send("Approve", { requestId }, session(ids.users.msEast));
    expect(
      await send(
        "Book",
        {
          requestId,
          booking: { bookingNo: "B-9", bookedLitres: 10_000 },
          carrierId: ids.carriers.a,
        },
        session(ids.users.msEast),
      ),
    ).toMatchObject(ok);
    return requestId;
  }

  it("lets a dispatcher create a driver for their carrier, who can then sign in", async () => {
    const created = (await send(
      "CreateDriver",
      { code: "drv-a9", fullName: "Nasser", mobile: "0509999999", password: "long-enough" },
      session(ids.users.carA),
    )) as { status: string; profileId: string };
    expect(created.status).toBe("accepted");
    const { rows } = await pool.query(
      "select code, role::text, carrier_id, phone, active from profiles where id = $1",
      [created.profileId],
    );
    expect(rows).toEqual([
      {
        code: "DRV-A9",
        role: "driver",
        carrier_id: ids.carriers.a,
        phone: "0509999999",
        active: true,
      },
    ]);
    const resolved = await new SqlActorResolver(pgDatabase(pool)).resolve(
      session(created.profileId),
    );
    expect(resolved?.actor).toEqual({
      kind: "driver",
      via: "account",
      profileId: created.profileId,
      carrierId: ids.carriers.a,
    });
  });

  it("runs a job with a driver account and keeps carrier_jobs.driver_id in step", async () => {
    const requestId = await booked();
    expect(
      await send(
        "CarrierAccept",
        { requestId, driverId: ids.users.drvA1, plate: "ABC 1" },
        session(ids.users.carA),
      ),
    ).toMatchObject(ok);
    expect(
      await send("RecordLoaded", { requestId, loadedLitres: 10_000 }, session(ids.users.drvA1)),
    ).toMatchObject(ok);
    expect(
      await send("RecordLoaded", { requestId, loadedLitres: 10_000 }, session(ids.users.drvA2)),
    ).toMatchObject({ status: "refused" });
    const { rows } = await pool.query(
      "select driver_id, driver_name, plate, loaded_litres from carrier_jobs where request_id = $1",
      [requestId],
    );
    expect(rows).toEqual([
      {
        driver_id: ids.users.drvA1,
        driver_name: "Saleh (Carrier A)",
        plate: "ABC 1",
        loaded_litres: 10_000,
      },
    ]);
    const note = await pool.query(
      "select kind from notifications where profile_id = $1 and ref = $2",
      [ids.users.drvA1, requestId],
    );
    expect(note.rows).toEqual([{ kind: "job_given_to_driver" }]);
  });

  it("revokes the job's links when the dispatcher gives the job to a driver account", async () => {
    const requestId = await booked();
    await send(
      "CarrierAccept",
      { requestId, driverName: "Typed", driverMobile: "05", plate: "ABC 1" },
      session(ids.users.carA),
    );
    expect(
      await send(
        "IssueJobLink",
        { requestId, token: "link-token-for-the-drivers-postgres-test" },
        session(ids.users.carA),
      ),
    ).toMatchObject(ok);
    expect(
      await send(
        "AssignDriver",
        { requestId, driverId: ids.users.drvA2, plate: "XYZ 9" },
        session(ids.users.carA),
      ),
    ).toMatchObject(ok);
    const links = await pool.query(
      "select revoked_at is not null as revoked from job_links where token_hash = $1",
      [await hashToken("link-token-for-the-drivers-postgres-test")],
    );
    expect(links.rows).toEqual([{ revoked: true }]);
  });

  it("shows a driver only the jobs given to them, and a dispatcher only their drivers", async () => {
    const mine = await booked();
    await send(
      "CarrierAccept",
      { requestId: mine, driverId: ids.users.drvA1, plate: "ABC 1" },
      session(ids.users.carA),
    );
    const seen = (who: string) =>
      as(pool, who, async (c) => {
        const jobs = await c.query<{ request_id: string }>("select request_id from carrier_jobs");
        const requests = await c.query<{ id: string }>("select id from fuel_requests");
        return {
          jobs: jobs.rows.map((r) => r.request_id),
          requests: requests.rows.map((r) => r.id),
        };
      });
    const a1 = await seen(ids.users.drvA1);
    expect(a1.jobs).toContain(mine);
    expect(a1.requests).toContain(mine);
    expect(a1.requests.length).toBe(a1.jobs.length);
    const a2 = await seen(ids.users.drvA2);
    expect(a2.jobs).not.toContain(mine);
    expect(a2.requests).not.toContain(mine);

    const drivers = await as(pool, ids.users.carA, (c) =>
      c.query<{ code: string }>("select code from profiles where role = 'driver' order by code"),
    );
    expect(drivers.rows.map((r) => r.code)).toEqual(expect.arrayContaining(["DRV-A1", "DRV-A2"]));
    expect(drivers.rows.map((r) => r.code)).not.toContain("DRV-B1");
    const asDriver = await as(pool, ids.users.drvA1, (c) =>
      c.query<{ code: string }>("select code from profiles"),
    );
    expect(asDriver.rows.map((r) => r.code)).toEqual(["DRV-A1"]);
  });

  it("retires a driver without an open job, after which they cannot sign in", async () => {
    const created = (await send(
      "CreateDriver",
      { code: "drv-a8", fullName: "Short stay", mobile: "0508888888", password: "long-enough" },
      session(ids.users.carA),
    )) as { profileId: string };
    expect(
      await send("RetireDriver", { profileId: created.profileId }, session(ids.users.carA)),
    ).toMatchObject(ok);
    expect(
      await new SqlActorResolver(pgDatabase(pool)).resolve(session(created.profileId)),
    ).toBeNull();
    expect(
      await send("RetireDriver", { profileId: ids.users.drvA1 }, session(ids.users.carA)),
    ).toMatchObject({ code: "driver_has_open_job" });
  });

  it("keeps the role and carrier together in the profiles table", async () => {
    await expect(
      pool.query("update profiles set carrier_id = null where id = $1", [ids.users.drvB1]),
    ).rejects.toThrow();
  });
});
