import type { Actor } from "../fuel-request";
import { businessDayOf, type StockMovement } from "../ledger";
import {
  evaluateShift,
  type ShiftContext,
  type ShiftDraft,
  type ShiftEvaluation,
} from "../shift-close";
import { err, ok, type Result } from "../shared/result";
import { addDays, riyadhInstant, type LocalDate } from "../shared/time";
import type { Halalas, Instant, Litres } from "../shared/units";

/** How long after a Business day ends it locks itself. */
export const AUTO_LOCK_HOURS = 48;

export interface DayLock {
  day: LocalDate;
}

/**
 * Whether a Business day is locked: 48 hours after it ends (at the next day's Morning shift
 * start), or sooner when Management locked it by hand.
 */
export function isLocked(
  day: LocalDate,
  now: Instant,
  manualLocks: readonly DayLock[],
  morningStart = "06:00",
): boolean {
  if (manualLocks.some((lock) => lock.day === day)) return true;
  const dayEnds = riyadhInstant(addDays(day, 1), morningStart);
  return now.getTime() >= dayEnds.getTime() + AUTO_LOCK_HOURS * 3_600_000;
}

/** The latest Business day that has locked itself at `now`; every earlier day is locked too. */
export function lockedThrough(now: Instant, morningStart = "06:00"): LocalDate {
  // Day D locks at (D + 1) morning start + 48 h, so D is locked when now − 48 h is in Business day D + 1 or later.
  const reference = new Date(now.getTime() - AUTO_LOCK_HOURS * 3_600_000);
  return addDays(businessDayOf(reference, { morningStart }), -1);
}

/** A closed Shift as it was closed: what was typed and what it was closed against. */
export interface ShiftInputs {
  draft: ShiftDraft;
  context: ShiftContext;
}

export type CorrectionChange =
  | { kind: "meter_reading"; nozzleId: string; current: Litres }
  | { kind: "dip"; tankId: string; dip: Litres }
  | { kind: "takings"; methodId: string; amountHalalas: Halalas };

export interface CorrectionContext {
  actor: Actor;
  now: Instant;
  /** New id for this Correction, chosen by the caller; movement ids derive from it. */
  correctionId: string;
  reason: string;
  /** The closed shift being corrected. */
  shift: ShiftInputs;
  /** The shift after it, if that one is closed too; null if it is still open or not started. */
  next: ShiftInputs | null;
}

export interface CorrectionRecord {
  id: string;
  reason: string;
  by: Actor;
  at: Instant;
  change: CorrectionChange;
  shift: { shiftId: string; before: ShiftEvaluation; after: ShiftEvaluation };
  next: { shiftId: string; before: ShiftEvaluation; after: ShiftEvaluation } | null;
  /** When the next shift is still open: the handed-over value its draft must now start from. */
  handOver:
    | { kind: "meter_reading"; nozzleId: string; previous: Litres }
    | { kind: "dip"; tankId: string; opening: Litres }
    | null;
  /** Correction movements, stamped in the shifts they correct; the ledger moves them past a Day lock. */
  movements: StockMovement[];
}

export interface CorrectionRefusal {
  code: "not_permitted" | "invalid_input" | "not_allowed_in_status" | "not_found";
  message: string;
}

const refuse = (code: CorrectionRefusal["code"], message: string) =>
  err<CorrectionRefusal>({ code, message });

/** Recompute a closed shift as if it were being closed again. */
const evaluate = (inputs: ShiftInputs) =>
  evaluateShift(inputs.draft, { ...inputs.context, alreadyClosed: false });

/**
 * A Correction by Management to a closed Shift. The shift is never edited: the record sits beside
 * it with the reason, the before and after figures of the shift (and of the next shift, which a
 * reading or dip correction ripples into), and correction movements for the stock (ADR 0006).
 */
export function correct(
  change: CorrectionChange,
  ctx: CorrectionContext,
): Result<CorrectionRecord, CorrectionRefusal> {
  if (ctx.actor.kind !== "management")
    return refuse("not_permitted", "Only Management corrects a closed shift");
  if (ctx.reason.trim() === "") return refuse("invalid_input", "A correction needs a reason");
  if (!ctx.shift.context.alreadyClosed) {
    return refuse("not_allowed_in_status", "The shift is still open: the station edits its draft");
  }

  const shift = ctx.shift;
  let corrected: ShiftInputs;
  let next: ShiftInputs | null = null;
  let handOver: CorrectionRecord["handOver"] = null;

  switch (change.kind) {
    case "meter_reading": {
      if (!shift.context.nozzles.some((n) => n.id === change.nozzleId)) {
        return refuse("not_found", `The shift has no nozzle ${change.nozzleId}`);
      }
      corrected = {
        ...shift,
        draft: {
          ...shift.draft,
          readings: shift.draft.readings.map((r) =>
            r.nozzleId === change.nozzleId ? { ...r, current: change.current } : r,
          ),
        },
      };
      if (ctx.next) {
        next = {
          ...ctx.next,
          context: {
            ...ctx.next.context,
            nozzles: ctx.next.context.nozzles.map((n) =>
              n.id === change.nozzleId ? { ...n, previous: change.current } : n,
            ),
          },
        };
      } else {
        handOver = { kind: "meter_reading", nozzleId: change.nozzleId, previous: change.current };
      }
      break;
    }
    case "dip": {
      if (!shift.context.tanks.some((t) => t.id === change.tankId)) {
        return refuse("not_found", `The shift has no tank ${change.tankId}`);
      }
      corrected = {
        ...shift,
        draft: {
          ...shift.draft,
          dips: shift.draft.dips.map((d) =>
            d.tankId === change.tankId ? { ...d, dip: change.dip } : d,
          ),
        },
      };
      if (ctx.next) {
        next = {
          ...ctx.next,
          context: {
            ...ctx.next.context,
            tanks: ctx.next.context.tanks.map((t) =>
              t.id === change.tankId ? { ...t, opening: change.dip } : t,
            ),
          },
        };
      } else {
        handOver = { kind: "dip", tankId: change.tankId, opening: change.dip };
      }
      break;
    }
    case "takings": {
      const others = shift.draft.takings.filter((t) => t.methodId !== change.methodId);
      corrected = {
        ...shift,
        draft: {
          ...shift.draft,
          takings: [...others, { methodId: change.methodId, amountHalalas: change.amountHalalas }],
        },
      };
      break;
    }
  }

  const before = evaluate(shift);
  const after = evaluate(corrected);
  if (after.blockers.length > 0) {
    return refuse(
      "invalid_input",
      `The corrected shift would not close: ${after.blockers.map((b) => b.code).join(", ")}`,
    );
  }
  let nextFigures: CorrectionRecord["next"] = null;
  if (next && ctx.next) {
    const nextAfter = evaluate(next);
    if (nextAfter.blockers.length > 0) {
      return refuse(
        "invalid_input",
        `The next shift would not close: ${nextAfter.blockers.map((b) => b.code).join(", ")}`,
      );
    }
    nextFigures = { shiftId: next.context.shiftId, before: evaluate(ctx.next), after: nextAfter };
  }

  const movements = [
    ...movementsFor(ctx.correctionId, shift.context, before, after),
    ...(nextFigures && next
      ? movementsFor(ctx.correctionId, next.context, nextFigures.before, nextFigures.after)
      : []),
  ];

  return ok({
    id: ctx.correctionId,
    reason: ctx.reason.trim(),
    by: ctx.actor,
    at: ctx.now,
    change,
    shift: { shiftId: shift.context.shiftId, before, after },
    next: nextFigures,
    handOver,
    movements,
  });
}

/** Per tank, a correction for the change in sales and one for the change in the variance adjustment. */
function movementsFor(
  correctionId: string,
  context: ShiftContext,
  before: ShiftEvaluation,
  after: ShiftEvaluation,
): StockMovement[] {
  const at = new Date(context.end.getTime() - 1);
  const movements: StockMovement[] = [];
  for (const tankAfter of after.tanks) {
    const tankBefore = before.tanks.find((t) => t.tankId === tankAfter.tankId);
    if (!tankBefore) continue;
    const sale = -(tankAfter.dispensed - tankBefore.dispensed);
    const adjustment = (tankAfter.stockVariance ?? 0) - (tankBefore.stockVariance ?? 0);
    const base = `${correctionId}/${context.shiftId}`;
    if (sale)
      movements.push({
        id: `${base}/sale/${tankAfter.tankId}`,
        tankId: tankAfter.tankId,
        type: "correction",
        litres: sale,
        at,
      });
    if (adjustment) {
      movements.push({
        id: `${base}/adjustment/${tankAfter.tankId}`,
        tankId: tankAfter.tankId,
        type: "correction",
        litres: adjustment,
        at,
      });
    }
  }
  return movements;
}
