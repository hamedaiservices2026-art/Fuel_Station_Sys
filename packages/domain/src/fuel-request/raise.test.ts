import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import { actors, ctx, foldFor, NOW } from "./fixtures";
import type { RequestCommand } from "./types";

const raise = (
  lines: Extract<RequestCommand, { type: "RaiseRequests" }>["lines"],
): RequestCommand => ({
  type: "RaiseRequests",
  stationId: "OKT-001",
  neededBy: new Date("2026-12-10T12:00:00+03:00"),
  notes: "urgent",
  lines,
});

describe("RaiseRequests: one request per product per load (ADR 0003)", () => {
  it("splits a multi-product form into one New request per load", () => {
    const result = decide(
      null,
      raise([
        {
          productId: "95",
          litresPerLoad: 32_000,
          currentBalance: 10_000,
          requestIds: ["r1", "r2"],
        },
        { productId: "diesel", litresPerLoad: 36_000, currentBalance: 5_000, requestIds: ["r3"] },
      ]),
      ctx(actors.station1),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((e) => [e.requestId, e.type])).toEqual([
      ["r1", "Raised"],
      ["r2", "Raised"],
      ["r3", "Raised"],
    ]);
    const r3 = foldFor("r3", result.value);
    expect(r3).toMatchObject({
      status: "new",
      kind: "station",
      stationId: "OKT-001",
      deliveryStationId: "OKT-001",
      productId: "diesel",
      requestedLitres: 36_000,
      ownerId: null,
      notes: "urgent",
    });
    expect(result.value[0]?.at).toEqual(NOW);
  });
});

describe("RaiseRequests: refusals", () => {
  const line = (
    over: Partial<Extract<RequestCommand, { type: "RaiseRequests" }>["lines"][number]> = {},
  ) => ({
    productId: "95",
    litresPerLoad: 32_000,
    currentBalance: 10_000,
    requestIds: ["r1"],
    ...over,
  });

  it("refuses a station supervisor raising for another station", () => {
    const result = decide(null, raise([line()]), ctx(actors.station2));
    expect(result).toMatchObject({ ok: false, error: { code: "not_permitted" } });
  });

  it.each([actors.ahmed, actors.admin, actors.carrierA, actors.driverR1])(
    "refuses anyone but the station's supervisor (%o)",
    (actor) => {
      expect(decide(null, raise([line()]), ctx(actor))).toMatchObject({
        ok: false,
        error: { code: "not_permitted" },
      });
    },
  );

  it("refuses a product the station has no tank for (it sells what it has tanks for)", () => {
    const result = decide(null, raise([line({ productId: "98" })]), ctx(actors.station1));
    expect(result).toMatchObject({ ok: false, error: { code: "no_tank_for_product" } });
  });

  it("checks capacity summed across the product's tanks, plus the tolerance", () => {
    // OKT-001 has two 95 tanks: 40,000 + 20,000 = 60,000 L, tolerance 100 L
    expect(decide(null, raise([line({ currentBalance: 28_100 })]), ctx(actors.station1)).ok).toBe(
      true,
    );
    expect(
      decide(null, raise([line({ currentBalance: 28_101 })]), ctx(actors.station1)),
    ).toMatchObject({
      ok: false,
      error: { code: "over_capacity" },
    });
  });

  it("refuses the whole form when any line fails, so no partial set of requests is raised", () => {
    const result = decide(
      null,
      raise([
        line({ requestIds: ["r1"] }),
        line({ productId: "91", currentBalance: 39_000, requestIds: ["r2"] }),
      ]),
      ctx(actors.station1),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "over_capacity" } });
  });

  it.each([
    ["no lines", []],
    ["no loads", [line({ requestIds: [] })]],
    ["zero litres", [line({ litresPerLoad: 0 })]],
    ["fractional litres", [line({ litresPerLoad: 32_000.5 })]],
    ["negative balance", [line({ currentBalance: -1 })]],
    ["a repeated request id", [line({ requestIds: ["r1", "r1"] })]],
  ])("refuses %s", (_name, lines) => {
    expect(decide(null, raise(lines), ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses to raise over an existing request", () => {
    const existing = foldFor(
      "r1",
      (decide(null, raise([line()]), ctx(actors.station1)) as { value: never[] }).value,
    );
    expect(decide(existing, raise([line()]), ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "already_exists" },
    });
  });
});
