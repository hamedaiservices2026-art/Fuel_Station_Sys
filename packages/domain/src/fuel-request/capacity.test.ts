import { describe, expect, it } from "vitest";
import { loadsFitTogether } from "./capacity";
import { stations } from "./fixtures";
import { DEFAULT_REQUEST_LIMITS } from "./types";

const station = stations["OKT-001"] as NonNullable<(typeof stations)["OKT-001"]>;

// OKT-001 has 60,000 L of 95 across two tanks, plus the 100 L tolerance.
describe("loadsFitTogether: the warning for several loads of one product", () => {
  it("fits when the balance plus every load is within the product's tanks", () => {
    expect(
      loadsFitTogether(station, "95", 10_000, [25_000, 25_000], DEFAULT_REQUEST_LIMITS),
    ).toEqual({ fits: true, capacityLitres: 60_000, overByLitres: 0 });
  });

  it("warns by how much all the loads together exceed free space", () => {
    expect(
      loadsFitTogether(station, "95", 20_000, [32_000, 32_000], DEFAULT_REQUEST_LIMITS),
    ).toEqual({ fits: false, capacityLitres: 60_000, overByLitres: 23_900 });
  });

  it("has nothing to say about a product the station has no tank for", () => {
    expect(loadsFitTogether(station, "98", 0, [32_000], DEFAULT_REQUEST_LIMITS)).toEqual({
      fits: false,
      capacityLitres: 0,
      overByLitres: 31_900,
    });
  });
});
