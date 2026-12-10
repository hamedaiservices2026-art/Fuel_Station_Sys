import type { Litres } from "../shared/units";
import type { RequestLimits, StationFacts } from "./types";

/**
 * Whether several loads of one product fit the station's tanks together. Raising and booking only
 * check one load at a time (build notes default 1); this is the warning shown beside them, so a
 * truck is not booked into a station with no room for it (Hamed, 10 Dec 2026).
 */
export function loadsFitTogether(
  station: StationFacts,
  productId: string,
  balance: Litres,
  loads: readonly Litres[],
  limits: RequestLimits,
): { fits: boolean; capacityLitres: Litres; overByLitres: Litres } {
  const capacityLitres = station.tanks
    .filter((t) => t.productId === productId)
    .reduce((sum, t) => sum + t.capacityLitres, 0);
  const wanted = balance + loads.reduce((sum, l) => sum + l, 0);
  const overByLitres = Math.max(0, wanted - capacityLitres - limits.capacityToleranceLitres);
  return { fits: overByLitres === 0, capacityLitres, overByLitres };
}
