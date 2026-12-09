import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import {
  createGateway,
  PostgresShiftStore,
  PostgresStore,
  SqlActorResolver,
  type Credentials,
} from "@okten/gateway";
import { as, DATABASE_URL, freshDatabase, ids } from "./db";
import { pgDatabase } from "./pg-database";

/** A new station OKT-004 goes live and closes its first shifts through the gateway. */
describe.skipIf(!DATABASE_URL)("go-live and shift close through the gateway on Postgres", () => {
  let pool: pg.Pool;
  let clockNow = new Date("2026-12-09T06:30:00+03:00");
  let send: (
    type: string,
    payload: unknown,
    who: Credentials,
    commandId?: string,
  ) => Promise<unknown>;

  const station = randomUUID();
  const tank = randomUUID();
  const [n1, n2] = [randomUUID(), randomUUID()];
  const supervisor = randomUUID();
  let cash = "";
  const session = (userId: string): Credentials => ({ kind: "session", userId });

  beforeAll(async () => {
    pool = await freshDatabase("okten_shift_test");
    await pool.query(
      `insert into stations (id, org_id, code, name_ar, name_en, region_id, qr_code, terminal_id)
       values ($1, $2, 'OKT-004', 'محطة 4', 'Station 4', $3, 'QR-OKT-004', $4)`,
      [station, ids.org, ids.regions.east, ids.terminal],
    );
    await pool.query(
      `insert into tanks (id, org_id, station_id, product_id, code, capacity_litres) values ($1, $2, $3, $4, 'T1', 40000)`,
      [tank, ids.org, station, ids.products.p95],
    );
    await pool.query(
      `insert into nozzles (id, org_id, station_id, tank_id, pump_no, nozzle_no) values ($1, $3, $4, $5, 1, 1), ($2, $3, $4, $5, 1, 2)`,
      [n1, n2, ids.org, station, tank],
    );
    await pool.query("insert into auth.users (id, email) values ($1, 'st-004@okten.local')", [
      supervisor,
    ]);
    await pool.query(
      `insert into profiles (id, org_id, code, full_name, role, station_id) values ($1, $2, 'ST-004', 'Supervisor 4', 'station_supervisor', $3)`,
      [supervisor, ids.org, station],
    );
    const method = await pool.query("select id from payment_methods where code = 'cash'");
    cash = method.rows[0].id;

    const db = pgDatabase(pool);
    const clock = { now: () => clockNow };
    const store = new PostgresStore(db, clock);
    const handle = createGateway({
      store,
      shifts: new PostgresShiftStore(db, store),
      actors: new SqlActorResolver(db),
      clock,
    });
    send = (type, payload, who, commandId = randomUUID()) =>
      handle({ commandId, type, payload, issuedAt: clockNow.toISOString(), deviceId: "test" }, who);
  });

  afterAll(async () => {
    await pool?.end();
  });

  const close = (shift: "morning" | "night", over: Record<string, unknown> = {}) => ({
    shiftId: randomUUID(),
    stationId: station,
    businessDate: "2026-12-09",
    shift,
    attendantNames: ["Yousef"],
    readings: [
      { nozzleId: n1, current: 4_000, photoPath: "p/n1.jpg" },
      { nozzleId: n2, current: 2_500, photoPath: "p/n2.jpg" },
    ],
    dips: [{ tankId: tank, dip: 16_480 }],
    takings: [{ methodId: cash, amountHalalas: 815_500 }],
    ...over,
  });
  const stock = () =>
    as(pool, supervisor, (c) =>
      c
        .query("select stock_litres from tank_stock where tank_id = $1", [tank])
        .then((r) => r.rows[0]?.stock_litres),
    );

  it("refuses to close a shift before the station goes live", async () => {
    expect(await send("CloseShift", close("morning"), session(supervisor))).toMatchObject({
      code: "not_live",
    });
  });

  it("goes live once, setting stock to the opening dip", async () => {
    const goLive = {
      stationId: station,
      at: "2026-12-09T06:00:00+03:00",
      readings: [
        { nozzleId: n1, reading: 1_000 },
        { nozzleId: n2, reading: 2_000 },
      ],
      dips: [{ tankId: tank, dip: 20_000, movementId: randomUUID() }],
    };
    expect(await send("GoLive", goLive, session(ids.users.admin))).toMatchObject({
      status: "accepted",
    });
    expect(await stock()).toBe(20_000);
    expect(await send("GoLive", goLive, session(ids.users.admin))).toMatchObject({
      code: "go_live_blocked",
      details: [{ code: "already_live", ref: null }],
    });
  });

  it("refuses the Night shift while the Morning shift is open", async () => {
    clockNow = new Date("2026-12-10T06:10:00+03:00");
    expect(await send("CloseShift", close("night"), session(supervisor))).toMatchObject({
      code: "previous_shift_open",
    });
  });

  it("lists the blockers of an incomplete shift", async () => {
    const incomplete = close("morning", {
      readings: [{ nozzleId: n1, current: 4_000, photoPath: null }],
    });
    expect(await send("CloseShift", incomplete, session(supervisor))).toMatchObject({
      code: "shift_blocked",
      details: [
        { code: "missing_photo", ref: n1 },
        { code: "missing_reading", ref: n2 },
        { code: "missing_photo", ref: n2 },
      ],
    });
  });

  it("closes the Morning shift: figures, money, and stock equal to the dip", async () => {
    const commandId = randomUUID();
    const morning = close("morning");
    const outcome = await send("CloseShift", morning, session(supervisor), commandId);
    expect(outcome).toMatchObject({ status: "accepted", shiftId: morning.shiftId });
    expect(await send("CloseShift", morning, session(supervisor), commandId)).toEqual(outcome);

    expect(await stock()).toBe(16_480);
    const balance = await pool.query(
      "select opening, dispensed, book, dip, variance, red from tank_shift_balances where shift_id = $1",
      [morning.shiftId],
    );
    expect(balance.rows).toEqual([
      { opening: 20_000, dispensed: 3_500, book: 16_500, dip: 16_480, variance: -20, red: false },
    ]);
    const money = await pool.query(
      "select nozzle_sales_halalas::int as sales, cash_gap_halalas::int as gap from shift_money where shift_id = $1",
      [morning.shiftId],
    );
    expect(money.rows).toEqual([{ sales: 815_500, gap: 0 }]);
    // The station supervisor sees the shift's litres but not its SAR once it is closed.
    expect(
      await as(pool, supervisor, (c) =>
        c.query("select * from shift_money").then((r) => r.rows.length),
      ),
    ).toBe(0);
  });

  it("refuses closing the same shift twice", async () => {
    expect(await send("CloseShift", close("morning"), session(supervisor))).toMatchObject({
      code: "shift_blocked",
      details: [{ code: "already_closed", ref: null }],
    });
  });

  it("hands the Morning's readings and dip to the Night shift, and flags a cash shortage and a red tank", async () => {
    const night = close("night", {
      readings: [
        { nozzleId: n1, current: 6_000, photoPath: "a" },
        { nozzleId: n2, current: 2_500, photoPath: "b" },
      ],
      dips: [{ tankId: tank, dip: 14_400 }],
      takings: [{ methodId: cash, amountHalalas: 460_000 }],
    });
    expect(await send("CloseShift", night, session(supervisor))).toMatchObject({
      status: "accepted",
    });
    const readings = await pool.query(
      "select previous, current from nozzle_readings where shift_id = $1 order by previous",
      [night.shiftId],
    );
    expect(readings.rows).toEqual([
      { previous: 2_500, current: 2_500 },
      { previous: 4_000, current: 6_000 },
    ]);
    // 2,000 L x 2.33 = 4,660.00 SAR; 4,600.00 taken: 60.00 short
    const gap = await pool.query(
      "select cash_gap_halalas::int as gap from shift_money where shift_id = $1",
      [night.shiftId],
    );
    expect(gap.rows[0].gap).toBe(-6_000);
    // Book 16,480 - 2,000 = 14,480; dip 14,400 is 80 L (4%) short: red, so Management and the region owner hear too.
    const told = await pool.query("select kind from notifications where ref = $1 order by kind", [
      night.shiftId,
    ]);
    expect(told.rows.map((r) => r.kind)).toEqual(["cash_gap", "tank_variance", "tank_variance"]);
    // Night movements belong to the Business day the shift started.
    const days = await pool.query(
      "select distinct business_date::text as d from stock_movements where source_id = $1",
      [night.shiftId],
    );
    expect(days.rows).toEqual([{ d: "2026-12-09" }]);
    expect(await stock()).toBe(14_400);
  });
});
