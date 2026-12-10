import { describe, expect, it } from "vitest";
import { goLive, type GoLiveContext } from "./go-live";

const at = new Date("2026-12-01T06:00:00+03:00");
const ctx: GoLiveContext = {
  at,
  alreadyLive: false,
  nozzles: [{ id: "n1" }, { id: "n2" }],
  tanks: [
    { id: "t95", capacityLitres: 40_000, stock: 0 },
    { id: "t91", capacityLitres: 30_000, stock: 1_000 },
  ],
};
const input = {
  readings: [
    { nozzleId: "n1", reading: 100_000 },
    { nozzleId: "n2", reading: 55_000 },
  ],
  dips: [
    { tankId: "t95", dip: 18_000, movementId: "m1" },
    { tankId: "t91", dip: 900, movementId: "m2" },
  ],
};

describe("goLive: opening readings and dips", () => {
  it("sets each tank's stock to its opening dip with an adjustment", () => {
    const result = goLive(input, ctx);
    expect(result).toEqual({
      ok: true,
      value: {
        movements: [
          { id: "m1", tankId: "t95", type: "adjustment", litres: 18_000, at },
          { id: "m2", tankId: "t91", type: "adjustment", litres: -100, at },
        ],
      },
    });
  });

  it("needs a reading for every nozzle and a dip for every tank", () => {
    const result = goLive({ readings: input.readings.slice(1), dips: input.dips.slice(1) }, ctx);
    expect(result).toEqual({
      ok: false,
      error: [
        { code: "missing_reading", ref: "n1" },
        { code: "missing_dip", ref: "t95" },
      ],
    });
  });

  it("refuses a dip above capacity, fractional figures, and a station already live", () => {
    const bad = goLive(
      {
        readings: [
          { nozzleId: "n1", reading: 1.5 },
          { nozzleId: "n2", reading: 55_000 },
        ],
        dips: [
          { tankId: "t95", dip: 40_001, movementId: "m1" },
          { tankId: "t91", dip: 900, movementId: "m2" },
        ],
      },
      { ...ctx, alreadyLive: true },
    );
    expect(bad).toEqual({
      ok: false,
      error: [
        { code: "already_live", ref: null },
        { code: "invalid_reading", ref: "n1" },
        { code: "dip_above_capacity", ref: "t95" },
      ],
    });
  });
});
