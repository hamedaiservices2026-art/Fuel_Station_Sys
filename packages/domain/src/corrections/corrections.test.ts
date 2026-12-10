import { describe, expect, it } from "vitest";
import {
  correct,
  isLocked,
  lockedThrough,
  type CorrectionContext,
  type ShiftInputs,
} from "./corrections";
import { addDays } from "../shared/time";
import { context, draft } from "../shift-close/fixtures";
import type { Actor } from "../fuel-request";

const admin: Actor = { kind: "management", profileId: "admin" };
const NOW = new Date("2026-12-10T12:00:00+03:00");

const morning: ShiftInputs = { draft: draft(), context: context({ alreadyClosed: true }) };
const night: ShiftInputs = {
  context: context({
    shiftId: "s-0912-n",
    start: new Date("2026-12-09T18:00:00+03:00"),
    end: new Date("2026-12-10T06:00:00+03:00"),
    alreadyClosed: true,
    nozzles: [
      { id: "n1", tankId: "t95", previous: 104_000 },
      { id: "n2", tankId: "t95", previous: 51_500 },
      { id: "n3", tankId: "t91", previous: 13_000 },
    ],
    tanks: [
      { id: "t95", productId: "95", capacityLitres: 40_000, opening: 24_470 },
      { id: "t91", productId: "91", capacityLitres: 30_000, opening: 11_900 },
    ],
    receipts: [{ tankId: "t91", litres: 15_000, at: new Date("2026-12-09T18:30:00+03:00") }],
  }),
  draft: draft({
    readings: [
      { nozzleId: "n1", current: 108_000, photoPath: "a" },
      { nozzleId: "n2", current: 51_500, photoPath: "b" },
      { nozzleId: "n3", current: 14_000, photoPath: "c" },
    ],
    dips: [
      { tankId: "t95", dip: 20_450 },
      { tankId: "t91", dip: 25_880 },
    ],
    takings: [{ methodId: "cash", amountHalalas: 1_150_000 }],
  }),
};

const ctx = (over: Partial<CorrectionContext> = {}): CorrectionContext => ({
  actor: admin,
  now: NOW,
  correctionId: "c1",
  reason: "Attendant misread the meter",
  shift: morning,
  next: night,
  ...over,
});

describe("isLocked: Day lock", () => {
  // Business day 9 Dec ends at 06:00 on 10 Dec, so it locks at 06:00 on 12 Dec
  it("locks a Business day 48 hours after it ends", () => {
    expect(isLocked("2026-12-09", new Date("2026-12-12T05:59:00+03:00"), [])).toBe(false);
    expect(isLocked("2026-12-09", new Date("2026-12-12T06:00:00+03:00"), [])).toBe(true);
  });

  it("follows the station's Morning shift start", () => {
    expect(isLocked("2026-12-09", new Date("2026-12-12T05:30:00+03:00"), [], "05:00")).toBe(true);
  });

  it("locks sooner when Management locks the day by hand", () => {
    expect(
      isLocked("2026-12-09", new Date("2026-12-10T08:00:00+03:00"), [{ day: "2026-12-09" }]),
    ).toBe(true);
    expect(
      isLocked("2026-12-08", new Date("2026-12-09T08:00:00+03:00"), [{ day: "2026-12-09" }]),
    ).toBe(false);
  });
});

describe("correct: closing meter reading", () => {
  const change = { kind: "meter_reading", nozzleId: "n1", current: 103_900 } as const;

  it("changes this shift's and the next shift's litres and SAR", () => {
    const result = correct(change, ctx());
    if (!result.ok) throw new Error(result.error.message);
    const { shift, next } = result.value;
    expect(shift.after.tanks[0]).toMatchObject({
      dispensed: 5_400,
      book: 24_600,
      stockVariance: -130,
    });
    expect(shift.after.money.nozzleSalesHalalas - shift.before.money.nozzleSalesHalalas).toBe(
      -23_300,
    );
    expect(next?.after.nozzles[0]).toMatchObject({ previous: 103_900, dispensed: 4_100 });
    expect(next?.after.tanks[0]).toMatchObject({
      dispensed: 4_100,
      book: 20_370,
      stockVariance: 80,
    });
    expect(
      (next?.after.money.nozzleSalesHalalas ?? 0) - (next?.before.money.nozzleSalesHalalas ?? 0),
    ).toBe(23_300);
  });

  it("records correction movements that net to zero stock", () => {
    const result = correct(change, ctx());
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.movements).toEqual([
      {
        id: "c1/s-0912-m/sale/t95",
        tankId: "t95",
        type: "correction",
        litres: 100,
        at: new Date("2026-12-09T17:59:59.999+03:00"),
      },
      {
        id: "c1/s-0912-m/adjustment/t95",
        tankId: "t95",
        type: "correction",
        litres: -100,
        at: new Date("2026-12-09T17:59:59.999+03:00"),
      },
      {
        id: "c1/s-0912-n/sale/t95",
        tankId: "t95",
        type: "correction",
        litres: -100,
        at: new Date("2026-12-10T05:59:59.999+03:00"),
      },
      {
        id: "c1/s-0912-n/adjustment/t95",
        tankId: "t95",
        type: "correction",
        litres: 100,
        at: new Date("2026-12-10T05:59:59.999+03:00"),
      },
    ]);
    expect(result.value.movements.reduce((sum, m) => sum + m.litres, 0)).toBe(0);
  });

  it("hands the new reading over to the open next shift when the next shift is not closed yet", () => {
    const result = correct(change, ctx({ next: null }));
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.next).toBeNull();
    expect(result.value.handOver).toEqual({
      kind: "meter_reading",
      nozzleId: "n1",
      previous: 103_900,
    });
  });

  it("refuses a reading that would go above the next shift's closing reading", () => {
    expect(
      correct({ kind: "meter_reading", nozzleId: "n1", current: 108_001 }, ctx()),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses a reading below the shift's previous reading", () => {
    expect(
      correct({ kind: "meter_reading", nozzleId: "n1", current: 99_999 }, ctx()),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });
});

describe("correct: closing dip", () => {
  it("moves stock by the change, and the next shift's opening and variance follow", () => {
    const result = correct({ kind: "dip", tankId: "t95", dip: 24_500 }, ctx({ next: null }));
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.shift.after.tanks[0]).toMatchObject({ stockVariance: 0 });
    expect(result.value.movements).toEqual([
      expect.objectContaining({ id: "c1/s-0912-m/adjustment/t95", type: "correction", litres: 30 }),
    ]);
    expect(result.value.handOver).toEqual({ kind: "dip", tankId: "t95", opening: 24_500 });
  });

  it("nets to zero across both shifts when the next shift is closed", () => {
    const result = correct({ kind: "dip", tankId: "t95", dip: 24_500 }, ctx());
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.next?.after.tanks[0]).toMatchObject({
      opening: 24_500,
      stockVariance: -50,
    });
    expect(result.value.movements.reduce((sum, m) => sum + m.litres, 0)).toBe(0);
  });
});

describe("correct: takings", () => {
  it("changes the Cash gap and no stock", () => {
    const result = correct({ kind: "takings", methodId: "pos", amountHalalas: 935_500 }, ctx());
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.shift.after.money.cashGapHalalas).toBe(0);
    expect(result.value.movements).toEqual([]);
    expect(result.value.next).toBeNull();
  });
});

describe("correct: who and why", () => {
  it("refuses anyone but Management", () => {
    const station: Actor = { kind: "station_supervisor", profileId: "s", stationId: "OKT-001" };
    expect(
      correct({ kind: "dip", tankId: "t95", dip: 24_500 }, ctx({ actor: station })),
    ).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });

  it("refuses a correction without a reason", () => {
    expect(
      correct({ kind: "dip", tankId: "t95", dip: 24_500 }, ctx({ reason: " " })),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses correcting a shift that is not closed; an open shift is a draft the station edits", () => {
    const open = { ...morning, context: { ...morning.context, alreadyClosed: false } };
    expect(
      correct({ kind: "dip", tankId: "t95", dip: 24_500 }, ctx({ shift: open })),
    ).toMatchObject({
      ok: false,
      error: { code: "not_allowed_in_status" },
    });
  });

  it("refuses a nozzle or tank the shift does not have", () => {
    expect(correct({ kind: "dip", tankId: "t98", dip: 1 }, ctx())).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });
});

describe("lockedThrough", () => {
  it("is the latest Business day that has locked itself", () => {
    // 9 Dec locks at 06:00 on 12 Dec
    expect(lockedThrough(new Date("2026-12-12T05:59:00+03:00"))).toBe("2026-12-08");
    expect(lockedThrough(new Date("2026-12-12T06:00:00+03:00"))).toBe("2026-12-09");
  });

  it("agrees with isLocked", () => {
    for (const now of [
      "2026-12-12T05:59:00+03:00",
      "2026-12-12T06:00:00+03:00",
      "2026-12-31T23:00:00+03:00",
    ]) {
      const at = new Date(now);
      const day = lockedThrough(at);
      expect(isLocked(day, at, [])).toBe(true);
      expect(isLocked(addDays(day, 1), at, [])).toBe(false);
    }
  });
});
