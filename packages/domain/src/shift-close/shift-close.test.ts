import { describe, expect, it } from "vitest";
import { post } from "../ledger";
import { closeShift, evaluateShift } from "./shift-close";
import { context, draft, MORNING_END } from "./fixtures";

const LAST_INSTANT = new Date(MORNING_END.getTime() - 1);

describe("evaluateShift: nozzles", () => {
  it("computes Dispensed litres and Nozzle sales at the price in force at shift start", () => {
    const evaluation = evaluateShift(draft(), context());
    expect(evaluation.nozzles).toEqual([
      expect.objectContaining({
        nozzleId: "n1",
        previous: 100_000,
        current: 104_000,
        dispensed: 4_000,
        priceHalalas: 233,
        salesHalalas: 932_000,
      }),
      expect.objectContaining({ nozzleId: "n2", dispensed: 1_500, salesHalalas: 349_500 }),
      expect.objectContaining({
        nozzleId: "n3",
        dispensed: 3_000,
        priceHalalas: 218,
        salesHalalas: 654_000,
      }),
    ]);
  });
});

describe("evaluateShift: tanks", () => {
  it("computes Book balance and Stock variance per tank, counting only receipts inside the shift's hours", () => {
    const [t95, t91] = evaluateShift(draft(), context()).tanks;
    // 95: 20,000 opening + 10,000 received - 5,500 dispensed = 24,500 book; dip 24,470
    expect(t95).toMatchObject({
      opening: 20_000,
      received: 10_000,
      dispensed: 5_500,
      book: 24_500,
      dip: 24_470,
      stockVariance: -30,
    });
    // 91: the 18:30 receipt is the night shift's; 15,000 - 3,000 = 12,000 book; dip 11,900
    expect(t91).toMatchObject({ received: 0, dispensed: 3_000, book: 12_000, stockVariance: -100 });
  });

  it("flags red only when beyond 0.5% of dispensed AND above 50 L", () => {
    const [t95, t91] = evaluateShift(draft(), context()).tanks;
    // 30 / 5,500 = 0.55%: beyond the %, but 30 L is under the 50 L minimum
    expect(t95).toMatchObject({ varianceBasisPoints: -55, red: false });
    // 100 / 3,000 = 3.33%, and above 50 L
    expect(t91).toMatchObject({ varianceBasisPoints: -333, red: true });
  });

  it("is not red for a large gap that is within 0.5% of a big day's sales", () => {
    // 60 L short on 20,000 L dispensed = 0.3%
    const big = draft({
      readings: [
        { nozzleId: "n1", current: 115_000, photoPath: "a" },
        { nozzleId: "n2", current: 55_000, photoPath: "b" },
        { nozzleId: "n3", current: 13_000, photoPath: "c" },
      ],
      dips: [
        { tankId: "t95", dip: 9_940 },
        { tankId: "t91", dip: 12_000 },
      ],
    });
    expect(evaluateShift(big, context()).tanks[0]).toMatchObject({
      dispensed: 20_000,
      stockVariance: -60,
      red: false,
    });
  });

  it("handles a shift with no deliveries and no sales", () => {
    const quiet = draft({
      readings: [
        { nozzleId: "n1", current: 100_000, photoPath: "a" },
        { nozzleId: "n2", current: 50_000, photoPath: "b" },
        { nozzleId: "n3", current: 10_000, photoPath: "c" },
      ],
      dips: [
        { tankId: "t95", dip: 20_000 },
        { tankId: "t91", dip: 14_900 },
      ],
      takings: [],
    });
    const evaluation = evaluateShift(quiet, context({ receipts: [] }));
    expect(evaluation.tanks[0]).toMatchObject({
      dispensed: 0,
      book: 20_000,
      stockVariance: 0,
      varianceBasisPoints: null,
      red: false,
    });
    // 100 L gone with nothing sold: no % to compare, but above the litre minimum
    expect(evaluation.tanks[1]).toMatchObject({
      stockVariance: -100,
      varianceBasisPoints: null,
      red: true,
    });
    expect(evaluation.money).toMatchObject({ nozzleSalesHalalas: 0, cashGapHalalas: 0 });
    expect(evaluation.blockers).toEqual([]);
  });
});

describe("evaluateShift: money", () => {
  it("totals Nozzle sales, splits VAT and records the Cash gap", () => {
    expect(evaluateShift(draft(), context()).money).toEqual({
      nozzleSalesHalalas: 1_935_500,
      netHalalas: 1_683_043,
      vatHalalas: 252_457,
      takingsHalalas: 1_935_000,
      cashGapHalalas: -500,
    });
  });

  it("uses the price in force at shift start for the whole shift", () => {
    const prices = [
      ...context().prices,
      { productId: "95", priceHalalas: 250, validFrom: new Date("2026-12-09T12:00:00+03:00") },
    ];
    expect(evaluateShift(draft(), context({ prices })).nozzles[0]?.priceHalalas).toBe(233);
  });
});

describe("evaluateShift: blockers and flags", () => {
  const codes = (d = draft(), c = context()) => evaluateShift(d, c).blockers;

  it("has no blockers for a complete shift, and a cash gap never blocks", () => {
    expect(codes()).toEqual([]);
  });

  it("blocks on a missing reading or counter photo", () => {
    const d = draft();
    d.readings[0] = { nozzleId: "n1", current: null, photoPath: "p" };
    d.readings[1] = { nozzleId: "n2", current: 51_500, photoPath: "" };
    d.readings.pop();
    expect(codes(d)).toEqual([
      { code: "missing_reading", ref: "n1" },
      { code: "missing_photo", ref: "n2" },
      { code: "missing_reading", ref: "n3" },
      { code: "missing_photo", ref: "n3" },
    ]);
  });

  it("blocks on a current reading below the previous one", () => {
    const d = draft();
    d.readings[0] = { nozzleId: "n1", current: 99_999, photoPath: "p" };
    expect(codes(d)).toContainEqual({ code: "reading_below_previous", ref: "n1" });
  });

  it("blocks on a missing dip, or a dip above the tank's capacity", () => {
    expect(codes(draft({ dips: [{ tankId: "t95", dip: 40_001 }] }))).toEqual([
      { code: "dip_above_capacity", ref: "t95" },
      { code: "missing_dip", ref: "t91" },
    ]);
  });

  it("blocks on fractional or negative figures", () => {
    const d = draft({
      dips: [
        { tankId: "t95", dip: -1 },
        { tankId: "t91", dip: 11_900 },
      ],
    });
    d.readings[2] = { nozzleId: "n3", current: 13_000.5, photoPath: "p" };
    d.takings = [{ methodId: "cash", amountHalalas: -5 }];
    expect(codes(d)).toEqual([
      { code: "invalid_reading", ref: "n3" },
      { code: "invalid_dip", ref: "t95" },
      { code: "invalid_takings", ref: "cash" },
    ]);
  });

  it("blocks when a product has no price at shift start", () => {
    const prices = context().prices.filter((p) => p.productId !== "91");
    expect(codes(draft(), context({ prices }))).toEqual([{ code: "no_price", ref: "91" }]);
  });

  it("blocks a shift that is already closed", () => {
    expect(codes(draft(), context({ alreadyClosed: true }))).toEqual([
      { code: "already_closed", ref: null },
    ]);
  });

  it("flags a nozzle dispensing over 20,000 L as unusual without blocking", () => {
    const d = draft();
    d.readings[0] = { nozzleId: "n1", current: 120_001, photoPath: "p" };
    const evaluation = evaluateShift(d, context());
    expect(evaluation.nozzles[0]).toMatchObject({ dispensed: 20_001, unusual: true });
    expect(evaluation.nozzles[1]?.unusual).toBe(false);
    expect(evaluation.blockers).not.toContainEqual(expect.objectContaining({ ref: "n1" }));
  });
});

describe("closeShift", () => {
  it("returns the figures and the stock movements: a sale and an adjustment per tank", () => {
    const result = closeShift(draft(), context());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.money.cashGapHalalas).toBe(-500);
    expect(result.value.movements).toEqual([
      { id: "s-0912-m/sale/t95", tankId: "t95", type: "sale", litres: -5_500, at: LAST_INSTANT },
      {
        id: "s-0912-m/adjustment/t95",
        tankId: "t95",
        type: "adjustment",
        litres: -30,
        at: LAST_INSTANT,
      },
      { id: "s-0912-m/sale/t91", tankId: "t91", type: "sale", litres: -3_000, at: LAST_INSTANT },
      {
        id: "s-0912-m/adjustment/t91",
        tankId: "t91",
        type: "adjustment",
        litres: -100,
        at: LAST_INSTANT,
      },
    ]);
  });

  it("leaves Stock equal to the dip after close (ADR 0002)", () => {
    const result = closeShift(draft(), context());
    if (!result.ok) throw new Error("refused");
    const t95 =
      20_000 +
      10_000 +
      result.value.movements.filter((m) => m.tankId === "t95").reduce((s, m) => s + m.litres, 0);
    expect(t95).toBe(24_470);
  });

  it("posts no movement for a tank that sold nothing and has no variance", () => {
    const quiet = draft({
      readings: [
        { nozzleId: "n1", current: 100_000, photoPath: "a" },
        { nozzleId: "n2", current: 50_000, photoPath: "b" },
        { nozzleId: "n3", current: 13_000, photoPath: "c" },
      ],
      dips: [
        { tankId: "t95", dip: 20_000 },
        { tankId: "t91", dip: 12_000 },
      ],
    });
    const result = closeShift(quiet, context({ receipts: [] }));
    expect(result.ok && result.value.movements.map((m) => m.id)).toEqual(["s-0912-m/sale/t91"]);
  });

  it("refuses to close with blockers and lists them", () => {
    expect(closeShift(draft({ dips: [] }), context())).toEqual({
      ok: false,
      error: [
        { code: "missing_dip", ref: "t95" },
        { code: "missing_dip", ref: "t91" },
      ],
    });
  });
});

describe("closeShift: Business day of the movements", () => {
  it("posts a Night shift's movements to the day the shift started, not the morning it ends", () => {
    const night = context({
      shiftId: "s-0912-n",
      start: new Date("2026-12-09T18:00:00+03:00"),
      end: new Date("2026-12-10T06:00:00+03:00"),
      receipts: [],
    });
    const result = closeShift(
      draft({
        dips: [
          { tankId: "t95", dip: 14_500 },
          { tankId: "t91", dip: 12_000 },
        ],
      }),
      night,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const posted = post(result.value.movements, { morningStart: "06:00", lockedDays: new Set() });
    expect(new Set(posted.map((m) => m.businessDay))).toEqual(new Set(["2026-12-09"]));
  });
});
