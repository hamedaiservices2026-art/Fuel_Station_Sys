import { describe, expect, it } from "vitest";
import { priceAt, salesAmount, splitVat } from "./pricing";

const prices = [
  { productId: "95", priceHalalas: 218, validFrom: new Date("2026-01-01T00:00:00+03:00") },
  { productId: "95", priceHalalas: 233, validFrom: new Date("2026-07-01T00:00:00+03:00") },
  { productId: "91", priceHalalas: 218, validFrom: new Date("2026-01-01T00:00:00+03:00") },
];

describe("priceAt", () => {
  it("returns the pump price in force at the given moment", () => {
    expect(priceAt("95", new Date("2026-06-30T23:59:00+03:00"), prices)?.priceHalalas).toBe(218);
    expect(priceAt("95", new Date("2026-07-01T00:00:00+03:00"), prices)?.priceHalalas).toBe(233);
  });
});

describe("priceAt with no price in force", () => {
  it("returns null before the product's first price", () => {
    expect(priceAt("95", new Date("2025-12-31T23:59:00+03:00"), prices)).toBeNull();
  });

  it("does not use another product's price", () => {
    expect(priceAt("98", new Date("2026-08-01T00:00:00+03:00"), prices)).toBeNull();
  });
});

describe("splitVat", () => {
  it("splits a VAT-inclusive amount at 15%", () => {
    // 115.00 SAR gross = 100.00 net + 15.00 VAT
    expect(splitVat(11_500)).toEqual({ net: 10_000, vat: 1_500 });
  });

  it("rounds net to the nearest halala and keeps net + VAT equal to gross", () => {
    // 2.33 SAR / 1.15 = 2.0261 -> net 2.03, VAT 0.30
    expect(splitVat(233)).toEqual({ net: 203, vat: 30 });
  });

  it("splits a negative amount (a correction) symmetrically", () => {
    expect(splitVat(-233)).toEqual({ net: -203, vat: -30 });
  });
});

describe("salesAmount", () => {
  it("prices whole litres at halalas per litre", () => {
    // 1,000 L at 2.18 SAR = 2,180.00 SAR
    expect(salesAmount(1_000, 218)).toBe(218_000);
  });
});
