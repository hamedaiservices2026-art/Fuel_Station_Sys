import type { Halalas, Instant } from "../shared/units";

/** One row of a Product's price history: VAT-inclusive halalas per litre, in force from `validFrom`. */
export interface PriceRow {
  productId: string;
  priceHalalas: Halalas;
  validFrom: Instant;
}

export type PumpPrice = PriceRow;

/** The Pump price of a Product in force at `at`, or null when none had started yet. */
export function priceAt(
  productId: string,
  at: Instant,
  prices: readonly PriceRow[],
): PumpPrice | null {
  let current: PumpPrice | null = null;
  for (const row of prices) {
    if (row.productId !== productId || row.validFrom.getTime() > at.getTime()) continue;
    if (!current || row.validFrom.getTime() > current.validFrom.getTime()) current = row;
  }
  return current;
}

/** Saudi VAT rate in basis points (15%). Stored Pump prices include it. */
export const VAT_BASIS_POINTS = 1_500;

/**
 * Split a VAT-inclusive amount: net = gross / 1.15 rounded to the halala, VAT = the rest,
 * so net + VAT always equals gross. Negative amounts (corrections) split symmetrically.
 */
export function splitVat(grossHalalas: Halalas): { net: Halalas; vat: Halalas } {
  const sign = grossHalalas < 0 ? -1 : 1;
  const gross = Math.abs(grossHalalas);
  const net = Math.round((gross * 10_000) / (10_000 + VAT_BASIS_POINTS));
  return { net: sign * net || 0, vat: sign * (gross - net) || 0 };
}

/** Nozzle sales for whole litres at a Pump price, in halalas. */
export function salesAmount(litres: number, priceHalalasPerLitre: Halalas): Halalas {
  return litres * priceHalalasPerLitre;
}
