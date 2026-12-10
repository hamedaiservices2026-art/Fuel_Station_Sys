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
  let morningId = "";
  let nightId = "";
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
    morningId = morning.shiftId;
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
    nightId = night.shiftId;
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

  const correct = (shiftId: string, change: unknown, over: Record<string, unknown> = {}) => ({
    correctionId: randomUUID(),
    shiftId,
    change,
    reason: "Attendant misread the meter",
    ...over,
  });

  it("lets the station ask for a correction, and tells Management", async () => {
    const correctionRequestId = randomUUID();
    expect(
      await send(
        "RequestCorrection",
        { correctionRequestId, shiftId: morningId, note: "Nozzle 1 was 3,900" },
        session(supervisor),
      ),
    ).toMatchObject({ status: "accepted" });
    const told = await pool.query(
      "select count(*)::int as n from notifications where kind = 'correction_requested' and ref = $1",
      [morningId],
    );
    expect(told.rows[0].n).toBeGreaterThan(0);
    expect(
      await send(
        "CorrectShift",
        correct(morningId, { kind: "meter_reading", nozzleId: n1, current: 3_900 }),
        session(supervisor),
      ),
    ).toMatchObject({ code: "not_permitted" });

    // Morning: 3,400 L dispensed, variance -120. Night now starts from 3,900: 2,100 L, variance +20.
    const outcome = await send(
      "CorrectShift",
      correct(
        morningId,
        { kind: "meter_reading", nozzleId: n1, current: 3_900 },
        { correctionRequestId },
      ),
      session(ids.users.admin),
    );
    expect(outcome).toMatchObject({ status: "accepted", shiftId: morningId });
    const readings = await pool.query(
      `select shift_id, previous, current from effective_nozzle_readings where nozzle_id = $1 and shift_id = any($2)`,
      [n1, [morningId, nightId]],
    );
    expect(readings.rows).toEqual(
      expect.arrayContaining([
        { shift_id: morningId, previous: 1_000, current: 3_900 },
        { shift_id: nightId, previous: 3_900, current: 6_000 },
      ]),
    );
    const record = await pool.query(
      "select next_shift_id, figures from corrections where shift_id = $1",
      [morningId],
    );
    expect(record.rows[0].next_shift_id).toBe(nightId);
    expect(record.rows[0].figures.shift.after.tanks[0]).toMatchObject({
      dispensed: 3_400,
      stockVariance: -120,
    });
    expect(record.rows[0].figures.next.after.tanks[0]).toMatchObject({
      dispensed: 2_100,
      stockVariance: 20,
    });
    const linked = await pool.query("select correction_id from correction_requests where id = $1", [
      correctionRequestId,
    ]);
    expect(linked.rows[0].correction_id).not.toBeNull();
    // Correction movements net to zero: stock still equals the last dip.
    expect(await stock()).toBe(14_400);
    const told2 = await pool.query(
      "select count(*)::int as n from notifications where kind = 'shift_corrected' and ref = $1",
      [morningId],
    );
    expect(told2.rows[0].n).toBe(1);
  });

  it("hands a corrected dip to the open next shift", async () => {
    expect(
      await send(
        "CorrectShift",
        correct(nightId, { kind: "dip", tankId: tank, dip: 14_450 }, { reason: "Re-dipped" }),
        session(ids.users.admin),
      ),
    ).toMatchObject({ status: "accepted" });
    expect(await stock()).toBe(14_450);
  });

  it("saves the open shift's draft, refuses a draft for a closed shift, and drops the draft at close", async () => {
    const draft = {
      attendantNames: ["Yousef"],
      readings: [{ nozzleId: n1, current: 6_200, photoPath: null }],
      dips: [],
      takings: [],
    };
    const save = (businessDate: string, shift: "morning" | "night") =>
      send(
        "SaveShiftDraft",
        { stationId: station, businessDate, shift, draft },
        session(supervisor),
      );
    expect(await save("2026-12-09", "night")).toMatchObject({ code: "already_closed" });
    expect(await save("2026-12-10", "morning")).toMatchObject({ status: "accepted" });
    expect(await save("2026-12-10", "morning")).toMatchObject({ status: "accepted" });
    const saved = await as(pool, supervisor, (c) =>
      c.query("select draft from shift_drafts").then((r) => r.rows),
    );
    expect(saved).toEqual([{ draft }]);

    clockNow = new Date("2026-12-10T17:20:00+03:00");
    expect(
      await send(
        "CloseShift",
        close("morning", { businessDate: "2026-12-10" }),
        session(supervisor),
      ),
    ).toMatchObject({
      code: "shift_not_ended",
    });
    clockNow = new Date("2026-12-10T17:35:00+03:00");
    // Opening is the corrected dip 14,450; 500 L dispensed, book 13,950, dip 14,000.
    const morning = close("morning", {
      businessDate: "2026-12-10",
      readings: [
        { nozzleId: n1, current: 6_500, photoPath: "a" },
        { nozzleId: n2, current: 2_500, photoPath: "b" },
      ],
      dips: [{ tankId: tank, dip: 14_000 }],
      takings: [{ methodId: cash, amountHalalas: 116_500 }],
    });
    expect(await send("CloseShift", morning, session(supervisor))).toMatchObject({
      status: "accepted",
    });
    const balance = await pool.query(
      "select opening, dispensed, variance from tank_shift_balances where shift_id = $1",
      [morning.shiftId],
    );
    expect(balance.rows).toEqual([{ opening: 14_450, dispensed: 500, variance: 50 }]);
    expect((await pool.query("select * from shift_drafts")).rows).toEqual([]);
    // What the next shift starts from, as the station's screen reads it.
    const handover = await as(pool, supervisor, (c) =>
      c.query(
        `select (select previous from nozzle_handover where nozzle_id = $1) as reading,
                (select opening from tank_handover where tank_id = $2) as dip`,
        [n1, tank],
      ),
    );
    expect(handover.rows[0]).toEqual({ reading: 6_500, dip: 14_000 });
    expect(await stock()).toBe(14_000);
  });

  it("counts a receipt confirmed after an early close in the next open shift", async () => {
    const product = await pool.query("select product_id from tanks where id = $1", [tank]);
    const receive = async (dipAfterAt: string, confirmed: string, litres: number) => {
      const request = randomUUID();
      const receipt = randomUUID();
      await pool.query(
        `insert into fuel_requests (id, org_id, kind, station_id, delivery_station_id, product_id, requested_litres, status)
         values ($1, $2, 'station', $3, $3, $4, $5, 'completed')`,
        [request, ids.org, station, product.rows[0].product_id, litres],
      );
      await pool.query(
        `insert into receipts (id, org_id, request_id, received_litres, delivery_variance, dip_after_at, confirmed_at, confirmed_by)
         values ($1, $2, $3, $4, 0, $5, ${confirmed}, $6)`,
        [receipt, ids.org, request, litres, dipAfterAt, supervisor],
      );
      await pool.query(
        `insert into receipt_tanks (org_id, receipt_id, tank_id, dip_before, dip_after, received_litres)
         values ($1, $2, $3, 0, $4, $4)`,
        [ids.org, receipt, tank, litres],
      );
    };
    // Both dips fall in the Morning shift of 10 Dec, which closed at 17:35. The first was
    // confirmed before the close (so the Morning counted it); the second after.
    await receive("2026-12-10T17:40:00+03:00", "now() - interval '1 hour'", 1_000);
    await receive("2026-12-10T17:50:00+03:00", "now() + interval '1 hour'", 2_000);
    const uncounted = await as(pool, supervisor, (c) =>
      c.query("select received_litres from uncounted_receipt_tanks where station_id = $1", [
        station,
      ]),
    );
    expect(uncounted.rows).toEqual([{ received_litres: 2_000 }]);

    const db = pgDatabase(pool);
    const shifts = new PostgresShiftStore(db, new PostgresStore(db, { now: () => clockNow }));
    const night = await shifts.loadShiftSetup(
      ids.org,
      station,
      "2026-12-10",
      "night",
      randomUUID(),
    );
    expect(night?.context.receipts).toEqual([
      { tankId: tank, litres: 2_000, at: new Date("2026-12-10T18:00:00+03:00") },
    ]);
  });
});
