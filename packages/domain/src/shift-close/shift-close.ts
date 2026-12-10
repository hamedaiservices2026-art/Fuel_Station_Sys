import type { StockMovement } from "../ledger";
import { priceAt, salesAmount, splitVat } from "../pricing";
import { err, ok, type Result } from "../shared/result";
import type {
  Blocker,
  ClosedShift,
  NozzleFigures,
  ShiftContext,
  ShiftDraft,
  ShiftEvaluation,
  TankFigures,
} from "./types";

const isWholeNonNegative = (n: number) => Number.isInteger(n) && n >= 0;
const blank = (s: string | null) => !s || s.trim() === "";

/**
 * The figures of a Shift as typed so far, and what still blocks closing it. The live screen and
 * the real close call this same function, so they can never disagree (module-structure.md).
 */
export function evaluateShift(draft: ShiftDraft, ctx: ShiftContext): ShiftEvaluation {
  const blockers: Blocker[] = [];
  if (ctx.alreadyClosed) blockers.push({ code: "already_closed", ref: null });

  const productOfTank = new Map(ctx.tanks.map((t) => [t.id, t.productId]));
  const priceOf = new Map<string, number | null>();
  for (const tank of ctx.tanks) {
    if (!priceOf.has(tank.productId)) {
      priceOf.set(
        tank.productId,
        priceAt(tank.productId, ctx.start, ctx.prices)?.priceHalalas ?? null,
      );
    }
  }

  const nozzles: NozzleFigures[] = ctx.nozzles.map((nozzle) => {
    const typed = draft.readings.find((r) => r.nozzleId === nozzle.id);
    const current = typed?.current ?? null;
    let dispensed: number | null = null;
    if (current === null) blockers.push({ code: "missing_reading", ref: nozzle.id });
    else if (!isWholeNonNegative(current))
      blockers.push({ code: "invalid_reading", ref: nozzle.id });
    if (blank(typed?.photoPath ?? null)) blockers.push({ code: "missing_photo", ref: nozzle.id });
    if (current !== null && isWholeNonNegative(current)) {
      if (current < nozzle.previous)
        blockers.push({ code: "reading_below_previous", ref: nozzle.id });
      else dispensed = current - nozzle.previous;
    }
    const price = priceOf.get(productOfTank.get(nozzle.tankId) ?? "") ?? null;
    return {
      nozzleId: nozzle.id,
      tankId: nozzle.tankId,
      previous: nozzle.previous,
      current,
      dispensed,
      priceHalalas: price,
      salesHalalas: dispensed !== null && price !== null ? salesAmount(dispensed, price) : null,
      unusual: dispensed !== null && dispensed > ctx.limits.unusualReadingLitres,
    };
  });

  const tanks: TankFigures[] = ctx.tanks.map((tank) => {
    const received = ctx.receipts
      .filter((r) => r.tankId === tank.id && r.at >= ctx.start && r.at < ctx.end)
      .reduce((sum, r) => sum + r.litres, 0);
    const dispensed = nozzles
      .filter((n) => n.tankId === tank.id)
      .reduce((sum, n) => sum + (n.dispensed ?? 0), 0);
    const book = tank.opening + received - dispensed;
    const typed = draft.dips.find((d) => d.tankId === tank.id)?.dip ?? null;
    let dip: number | null = null;
    if (typed === null) blockers.push({ code: "missing_dip", ref: tank.id });
    else if (!isWholeNonNegative(typed)) blockers.push({ code: "invalid_dip", ref: tank.id });
    else if (typed > tank.capacityLitres)
      blockers.push({ code: "dip_above_capacity", ref: tank.id });
    else dip = typed;

    const stockVariance = dip === null ? null : dip - book;
    const gap = Math.abs(stockVariance ?? 0);
    const varianceBasisPoints =
      stockVariance === null || dispensed === 0
        ? null
        : Math.round((stockVariance * 10_000) / dispensed) || 0;
    const beyondPercent =
      dispensed === 0 || gap * 10_000 > ctx.limits.tankVarianceBasisPoints * dispensed;
    return {
      tankId: tank.id,
      productId: tank.productId,
      opening: tank.opening,
      received,
      dispensed,
      book,
      dip,
      stockVariance,
      varianceBasisPoints,
      red: stockVariance !== null && beyondPercent && gap > ctx.limits.tankVarianceMinLitres,
    };
  });

  for (const [productId, price] of priceOf) {
    if (price === null) blockers.push({ code: "no_price", ref: productId });
  }
  for (const taking of draft.takings) {
    if (!isWholeNonNegative(taking.amountHalalas))
      blockers.push({ code: "invalid_takings", ref: taking.methodId });
  }

  const nozzleSalesHalalas = nozzles.reduce((sum, n) => sum + (n.salesHalalas ?? 0), 0);
  const takingsHalalas = draft.takings.reduce((sum, t) => sum + t.amountHalalas, 0);
  const { net, vat } = splitVat(nozzleSalesHalalas);
  return {
    nozzles,
    tanks,
    money: {
      nozzleSalesHalalas,
      netHalalas: net,
      vatHalalas: vat,
      takingsHalalas,
      cashGapHalalas: takingsHalalas - nozzleSalesHalalas,
    },
    blockers,
  };
}

/**
 * Close the Shift: the same figures, plus the movements that leave each tank's Stock equal to
 * its closing Dip (ADR 0002). Movement ids derive from the shift id, so a retried close
 * produces the same rows.
 */
export function closeShift(draft: ShiftDraft, ctx: ShiftContext): Result<ClosedShift, Blocker[]> {
  const evaluation = evaluateShift(draft, ctx);
  if (evaluation.blockers.length > 0) return err(evaluation.blockers);
  // The shift's last instant: its end belongs to the next shift (and, for a Night shift, the next day).
  const at = new Date(ctx.end.getTime() - 1);
  const movements: StockMovement[] = [];
  for (const tank of evaluation.tanks) {
    if (tank.dispensed > 0) {
      movements.push({
        id: `${ctx.shiftId}/sale/${tank.tankId}`,
        tankId: tank.tankId,
        type: "sale",
        litres: -tank.dispensed,
        at,
      });
    }
    if (tank.stockVariance) {
      movements.push({
        id: `${ctx.shiftId}/adjustment/${tank.tankId}`,
        tankId: tank.tankId,
        type: "adjustment",
        litres: tank.stockVariance,
        at,
      });
    }
  }
  return ok({ ...evaluation, movements });
}
