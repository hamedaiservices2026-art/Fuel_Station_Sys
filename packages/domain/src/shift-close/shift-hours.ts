import { addDays, riyadhInstant, type LocalDate } from "../shared/time";
import type { Instant } from "../shared/units";

export type ShiftKind = "morning" | "night";

/** A station's shift start times, Riyadh wall clock "HH:MM" (default 06:00 and 18:00). */
export interface ShiftTimes {
  morningStart: string;
  nightStart: string;
}

/** The hours of a Shift. A Night shift belongs to the Business day it starts and ends the next morning. */
export function shiftHours(
  businessDate: LocalDate,
  shift: ShiftKind,
  times: ShiftTimes,
): { start: Instant; end: Instant } {
  return shift === "morning"
    ? {
        start: riyadhInstant(businessDate, times.morningStart),
        end: riyadhInstant(businessDate, times.nightStart),
      }
    : {
        start: riyadhInstant(businessDate, times.nightStart),
        end: riyadhInstant(addDays(businessDate, 1), times.morningStart),
      };
}

/** The Shift handed over to this one. */
export function previousShift(
  businessDate: LocalDate,
  shift: ShiftKind,
): { businessDate: LocalDate; shift: ShiftKind } {
  return shift === "night"
    ? { businessDate, shift: "morning" }
    : { businessDate: addDays(businessDate, -1), shift: "night" };
}

/** The Shift this one hands over to. */
export function nextShift(
  businessDate: LocalDate,
  shift: ShiftKind,
): { businessDate: LocalDate; shift: ShiftKind } {
  return shift === "morning"
    ? { businessDate, shift: "night" }
    : { businessDate: addDays(businessDate, 1), shift: "morning" };
}
