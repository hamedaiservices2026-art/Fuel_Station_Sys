import type { StockMovement } from "../ledger";
import { err, ok, type Result } from "../shared/result";
import type { Instant, Litres } from "../shared/units";
import type { Blocker } from "./types";

export interface GoLiveInput {
  readings: { nozzleId: string; reading: Litres }[];
  dips: { tankId: string; dip: Litres; movementId: string }[];
}

export interface GoLiveContext {
  at: Instant;
  /** The station has opening figures already; go-live happens once. */
  alreadyLive: boolean;
  nozzles: { id: string }[];
  /** Each tank with its Stock now (normally zero before go-live). */
  tanks: { id: string; capacityLitres: Litres; stock: Litres }[];
}

const isWholeNonNegative = (n: number) => Number.isInteger(n) && n >= 0;

/**
 * A station's go-live: the opening Meter readings its first Shift takes as previous, and the
 * opening Dips, posted as adjustments so each tank's Stock equals its dip (ADR 0002).
 */
export function goLive(
  input: GoLiveInput,
  ctx: GoLiveContext,
): Result<{ movements: StockMovement[] }, Blocker[]> {
  const blockers: Blocker[] = [];
  if (ctx.alreadyLive) blockers.push({ code: "already_closed", ref: null });
  for (const nozzle of ctx.nozzles) {
    const typed = input.readings.find((r) => r.nozzleId === nozzle.id);
    if (!typed) blockers.push({ code: "missing_reading", ref: nozzle.id });
    else if (!isWholeNonNegative(typed.reading))
      blockers.push({ code: "invalid_reading", ref: nozzle.id });
  }
  const movements: StockMovement[] = [];
  for (const tank of ctx.tanks) {
    const typed = input.dips.find((d) => d.tankId === tank.id);
    if (!typed) blockers.push({ code: "missing_dip", ref: tank.id });
    else if (!isWholeNonNegative(typed.dip)) blockers.push({ code: "invalid_dip", ref: tank.id });
    else if (typed.dip > tank.capacityLitres)
      blockers.push({ code: "dip_above_capacity", ref: tank.id });
    else if (typed.dip !== tank.stock) {
      movements.push({
        id: typed.movementId,
        tankId: tank.id,
        type: "adjustment",
        litres: typed.dip - tank.stock,
        at: ctx.at,
      });
    }
  }
  return blockers.length > 0 ? err(blockers) : ok({ movements });
}
