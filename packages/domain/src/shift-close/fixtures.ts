import type { ShiftContext, ShiftDraft } from "./types";

export const MORNING_START = new Date("2026-12-09T06:00:00+03:00");
export const MORNING_END = new Date("2026-12-09T18:00:00+03:00");

/** OKT-001's morning shift on 9 Dec: a 95 tank with two nozzles, a 91 tank with one. */
export const context = (over: Partial<ShiftContext> = {}): ShiftContext => ({
  shiftId: "s-0912-m",
  start: MORNING_START,
  end: MORNING_END,
  alreadyClosed: false,
  nozzles: [
    { id: "n1", tankId: "t95", previous: 100_000 },
    { id: "n2", tankId: "t95", previous: 50_000 },
    { id: "n3", tankId: "t91", previous: 10_000 },
  ],
  tanks: [
    { id: "t95", productId: "95", capacityLitres: 40_000, opening: 20_000 },
    { id: "t91", productId: "91", capacityLitres: 30_000, opening: 15_000 },
  ],
  receipts: [
    { tankId: "t95", litres: 10_000, at: new Date("2026-12-09T10:00:00+03:00") },
    // after-unloading dip at 18:30 belongs to the night shift (ADR 0007)
    { tankId: "t91", litres: 20_000, at: new Date("2026-12-09T18:30:00+03:00") },
  ],
  prices: [
    { productId: "95", priceHalalas: 233, validFrom: new Date("2026-01-01T00:00:00+03:00") },
    { productId: "91", priceHalalas: 218, validFrom: new Date("2026-01-01T00:00:00+03:00") },
  ],
  limits: { tankVarianceBasisPoints: 50, tankVarianceMinLitres: 50, unusualReadingLitres: 20_000 },
  ...over,
});

export const draft = (over: Partial<ShiftDraft> = {}): ShiftDraft => ({
  attendantNames: ["Yousef", "Karim"],
  readings: [
    { nozzleId: "n1", current: 104_000, photoPath: "p/n1.jpg" },
    { nozzleId: "n2", current: 51_500, photoPath: "p/n2.jpg" },
    { nozzleId: "n3", current: 13_000, photoPath: "p/n3.jpg" },
  ],
  dips: [
    { tankId: "t95", dip: 24_470 },
    { tankId: "t91", dip: 11_900 },
  ],
  takings: [
    { methodId: "cash", amountHalalas: 1_000_000 },
    { methodId: "pos", amountHalalas: 935_000 },
  ],
  ...over,
});
