import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import {
  createGateway,
  PostgresJobLinkStore,
  PostgresStore,
  SqlActorResolver,
  type Credentials,
} from "@okten/gateway";
import { as, DATABASE_URL, freshDatabase, ids } from "./db";
import { pgDatabase } from "./pg-database";

describe.skipIf(!DATABASE_URL)("Command gateway on Postgres", () => {
  let pool: pg.Pool;
  let send: (
    type: string,
    payload: unknown,
    who: Credentials,
    commandId?: string,
  ) => Promise<unknown>;
  const now = new Date("2026-12-09T08:00:00+03:00");
  const session = (userId: string): Credentials => ({ kind: "session", userId });

  beforeAll(async () => {
    pool = await freshDatabase("okten_gateway_test");
    const db = pgDatabase(pool);
    const clock = { now: () => now };
    const handle = createGateway({
      store: new PostgresStore(db, clock),
      jobLinks: new PostgresJobLinkStore(db),
      actors: new SqlActorResolver(db),
      clock,
    });
    send = (type, payload, who, commandId = randomUUID()) =>
      handle({ commandId, type, payload, issuedAt: now.toISOString(), deviceId: "test" }, who);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("runs a request from raise to receipt and keeps every table in step", async () => {
    const requestId = randomUUID();
    const movementId = randomUUID();
    const ok = { status: "accepted" };
    expect(
      await send(
        "RaiseRequests",
        {
          stationId: ids.stations.okt001,
          neededBy: null,
          notes: null,
          lines: [
            {
              productId: ids.products.p95,
              litresPerLoad: 32_000,
              currentBalance: 20_000,
              requestIds: [requestId],
            },
          ],
        },
        session(ids.users.st001),
      ),
    ).toMatchObject(ok);
    expect(await send("Take", { requestId }, session(ids.users.msEast))).toMatchObject(ok);
    expect(await send("Approve", { requestId }, session(ids.users.msEast))).toMatchObject(ok);
    expect(
      await send(
        "Book",
        {
          requestId,
          booking: { bookingNo: "B-77", bookedLitres: 32_000 },
          carrierId: ids.carriers.a,
        },
        session(ids.users.msEast),
      ),
    ).toMatchObject(ok);
    expect(
      await send(
        "CarrierAccept",
        { requestId, driverName: "Saleh", plate: "ABC 1234", driverMobile: "0500000000" },
        session(ids.users.carA),
      ),
    ).toMatchObject(ok);

    // The dispatcher shares a Job link; only its hash is stored, and a new link replaces the old.
    const first = "job-link-secret-first-0123456789abcdef";
    const token = "job-link-secret-second-0123456789abcdef";
    expect(
      await send("IssueJobLink", { requestId, token: first }, session(ids.users.carB)),
    ).toMatchObject({
      code: "not_permitted",
    });
    expect(
      await send("IssueJobLink", { requestId, token: first }, session(ids.users.carA)),
    ).toMatchObject(ok);
    expect(await send("IssueJobLink", { requestId, token }, session(ids.users.carA))).toMatchObject(
      ok,
    );
    const stored = await pool.query(
      "select token_hash, revoked_at is not null as revoked from job_links order by created_at, revoked_at nulls last",
    );
    expect(stored.rows.map((r) => r.revoked)).toEqual([true, false]);
    expect(stored.rows.some((r) => r.token_hash === first || r.token_hash === token)).toBe(false);
    expect(
      await send(
        "RecordLoaded",
        { requestId, loadedLitres: 32_000 },
        { kind: "job_link", token: first },
      ),
    ).toMatchObject({ code: "unauthenticated" });
    const driver: Credentials = { kind: "job_link", token };
    // The Driver's page reads the job without an account; the replaced link opens nothing.
    const opened = await as(pool, null, (c) =>
      c.query("select job_for_link($1) as j, job_for_link($2) as old", [token, first]),
    );
    expect(opened.rows[0].j).toMatchObject({
      requestId,
      status: "accepted",
      productCode: "95",
      station: { code: "OKT-001" },
      bookingNo: "B-77",
      plate: "ABC 1234",
    });
    expect(opened.rows[0].old).toBeNull();
    expect(await send("RecordLoaded", { requestId, loadedLitres: 32_000 }, driver)).toMatchObject(
      ok,
    );
    expect(await send("CheckQr", { requestId, code: "QR-OKT-002" }, driver)).toMatchObject({
      code: "wrong_station",
    });
    expect(await send("CheckQr", { requestId, code: "QR-OKT-001" }, driver)).toMatchObject(ok);
    expect(
      await send(
        "RecordDelivered",
        { requestId, deliveredLitres: 32_000, deliveryNotePath: "notes/1.jpg" },
        driver,
      ),
    ).toMatchObject(ok);
    const tank2 = "00000000-0000-0000-0006-000000000013";
    expect(
      await send(
        "ConfirmReceipt",
        {
          requestId,
          tanks: [
            {
              tankId: ids.tanks.okt001_95,
              dipBefore: 20_000,
              dipAfter: 40_000,
              receivedLitres: 20_000,
            },
            { tankId: tank2, dipBefore: 8_000, dipAfter: 20_000, receivedLitres: 12_000 },
          ],
          dipAfterAt: "2026-12-09T07:50:00+03:00",
          movementIds: [movementId, randomUUID()],
        },
        session(ids.users.st001),
      ),
    ).toMatchObject(ok);

    const row = await pool.query(
      "select status, version, carrier_id from fuel_requests where id = $1",
      [requestId],
    );
    expect(row.rows[0]).toMatchObject({
      status: "completed",
      version: 9,
      carrier_id: ids.carriers.a,
    });
    const job = await pool.query(
      "select response, qr, loaded_litres, delivered_litres, ended from carrier_jobs where request_id = $1",
      [requestId],
    );
    expect(job.rows).toEqual([
      {
        response: "accepted",
        qr: "checked",
        loaded_litres: 32_000,
        delivered_litres: 32_000,
        ended: "delivered",
      },
    ]);
    const moves = await pool.query(
      "select tank_id, type, litres, business_date::text from stock_movements where source_id = $1 order by litres desc",
      [requestId],
    );
    expect(moves.rows).toEqual([
      {
        tank_id: ids.tanks.okt001_95,
        type: "delivery_in",
        litres: 20_000,
        business_date: "2026-12-09",
      },
      { tank_id: tank2, type: "delivery_in", litres: 12_000, business_date: "2026-12-09" },
    ]);

    // The link stops working once the job closes.
    expect(await send("RecordLoaded", { requestId, loadedLitres: 1 }, driver)).toMatchObject({
      code: "unauthenticated",
    });

    // The station supervisor was told the load was waiting; the carrier was told about the job.
    const told = await as(pool, ids.users.st001, (c) =>
      c
        .query("select kind from notifications where ref = $1", [requestId])
        .then((r) => r.rows.map((x) => x.kind)),
    );
    expect(told).toEqual(["delivery_waiting_receipt"]);
    const events = await as(pool, ids.users.st001, (c) =>
      c
        .query("select type from request_events where request_id = $1 order by seq", [requestId])
        .then((r) => r.rows.map((x) => x.type)),
    );
    expect(events).toEqual([
      "Raised",
      "Taken",
      "Approved",
      "Booked",
      "CarrierAccepted",
      "Loaded",
      "QrChecked",
      "Delivered",
      "ReceiptConfirmed",
    ]);
  });

  it("answers a retried command once, and refuses the second of two concurrent changes", async () => {
    const requestId = randomUUID();
    const commandId = randomUUID();
    const raise = {
      stationId: ids.stations.okt002,
      neededBy: null,
      notes: null,
      lines: [
        {
          productId: ids.products.p95,
          litresPerLoad: 32_000,
          currentBalance: 0,
          requestIds: [requestId],
        },
      ],
    };
    const first = await send("RaiseRequests", raise, session(ids.users.st002), commandId);
    expect(await send("RaiseRequests", raise, session(ids.users.st002), commandId)).toEqual(first);
    const count = await pool.query(
      "select count(*)::int as n from request_events where request_id = $1",
      [requestId],
    );
    expect(count.rows[0].n).toBe(1);

    const outcomes = await Promise.all([
      send("Take", { requestId }, session(ids.users.msEast)),
      send("Cancel", { requestId, reason: null }, session(ids.users.st002)),
    ]);
    expect(outcomes.map((o) => (o as { status: string }).status).sort()).toEqual([
      "accepted",
      "refused",
    ]);
  });
});
