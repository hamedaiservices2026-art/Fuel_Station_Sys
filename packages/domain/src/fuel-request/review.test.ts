import { describe, expect, it } from "vitest";
import { decide } from "./decide";
import { actors, apply, ctx, NOW, requestAfter } from "./fixtures";
import type { RequestCommand } from "./types";

describe("Take", () => {
  it("makes the region's movement supervisor the Request owner", () => {
    const taken = apply(requestAfter(1), { type: "Take" }, actors.ahmed);
    expect(taken).toMatchObject({ status: "taken", ownerId: "ahmed" });
  });

  it("refuses a movement supervisor who does not own the station's region", () => {
    expect(decide(requestAfter(1), { type: "Take" }, ctx(actors.omar))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });

  it("lets the covering supervisor take during Vacation cover", () => {
    const covering = {
      ...ctx(actors.omar),
      regionOwners: [
        ...ctx(actors.omar).regionOwners,
        {
          regionId: "eastern",
          profileId: "omar",
          fromDate: "2026-12-01",
          toDate: "2026-12-31",
          isCover: true,
        },
      ],
    };
    expect(decide(requestAfter(1), { type: "Take" }, covering).ok).toBe(true);
  });
});

describe("Approve and Reject", () => {
  it("lets the owner approve", () => {
    expect(apply(requestAfter(2), { type: "Approve" }, actors.ahmed).status).toBe("approved");
  });

  it("lets the owner reject with a reason", () => {
    const rejected = apply(
      requestAfter(2),
      { type: "Reject", reason: "Tank still holds enough" },
      actors.ahmed,
    );
    expect(rejected).toMatchObject({ status: "rejected", reason: "Tank still holds enough" });
  });

  it("refuses a rejection without a reason", () => {
    expect(
      decide(requestAfter(2), { type: "Reject", reason: "  " }, ctx(actors.ahmed)),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses another supervisor approving a request they do not own", () => {
    expect(decide(requestAfter(2), { type: "Approve" }, ctx(actors.omar))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });
});

describe("Cancel", () => {
  it("lets the station cancel its own request while New", () => {
    expect(apply(requestAfter(1), { type: "Cancel", reason: null }, actors.station1).status).toBe(
      "cancelled",
    );
  });

  it("refuses the station once the request is taken; it asks the owner instead", () => {
    expect(
      decide(requestAfter(2), { type: "Cancel", reason: null }, ctx(actors.station1)),
    ).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });

  it.each([2, 3, 4, 5])(
    "lets the owner cancel after step %i (up to Accepted), with a reason",
    (steps) => {
      expect(
        apply(
          requestAfter(steps),
          { type: "Cancel", reason: "Station closed for works" },
          actors.ahmed,
        ).status,
      ).toBe("cancelled");
    },
  );

  it("refuses the owner cancelling without a reason", () => {
    expect(
      decide(requestAfter(3), { type: "Cancel", reason: null }, ctx(actors.ahmed)),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses any cancel after loading", () => {
    expect(
      decide(requestAfter(6), { type: "Cancel", reason: "x" }, ctx(actors.ahmed)),
    ).toMatchObject({
      ok: false,
      error: { code: "not_allowed_in_status" },
    });
  });
});

describe("CreateForStation", () => {
  const create = (stationId = "OKT-001", productId = "95"): RequestCommand => ({
    type: "CreateForStation",
    requestId: "r9",
    stationId,
    productId,
    litres: 32_000,
    neededBy: null,
    notes: null,
  });

  it("starts at Approved, owned by the movement supervisor who created it", () => {
    const created = apply(null, create(), actors.ahmed);
    expect(created).toMatchObject({
      id: "r9",
      status: "approved",
      ownerId: "ahmed",
      stationId: "OKT-001",
    });
  });

  it("refuses a supervisor creating for a station outside their regions", () => {
    expect(decide(null, create("OKT-050"), ctx(actors.ahmed))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });

  it("refuses a product the station has no tank for", () => {
    expect(decide(null, create("OKT-002", "diesel"), ctx(actors.ahmed))).toMatchObject({
      ok: false,
      error: { code: "no_tank_for_product" },
    });
  });

  it("refuses station supervisors and carriers", () => {
    expect(decide(null, create(), ctx(actors.station1))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
    expect(decide(null, create(), ctx(actors.carrierA))).toMatchObject({
      ok: false,
      error: { code: "not_permitted" },
    });
  });

  it("stamps the event with the time it was decided", () => {
    const result = decide(null, create(), ctx(actors.ahmed));
    expect(result.ok && result.value[0]?.at).toEqual(NOW);
  });
});
