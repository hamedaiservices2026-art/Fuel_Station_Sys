import { addDays, riyadhDate, riyadhInstant, type LocalDate } from "../shared/time";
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

/** The Shift whose hours include an instant. */
export function shiftAt(
  at: Instant,
  times: ShiftTimes,
): { businessDate: LocalDate; shift: ShiftKind } {
  const today = riyadhDate(at);
  for (const candidate of [
    { businessDate: addDays(today, -1), shift: "night" as const },
    { businessDate: today, shift: "morning" as const },
    { businessDate: today, shift: "night" as const },
  ]) {
    const { start, end } = shiftHours(candidate.businessDate, candidate.shift, times);
    if (at >= start && at < end) return candidate;
  }
  throw new Error("Shift times leave a gap"); // unreachable: the three shifts cover the whole day
}

/** How long before its end a Shift may be closed (Hamed, 10 Dec 2026). */
export const EARLY_CLOSE_MINUTES = 30;

/** The earliest moment a Shift ending at `end` may be closed. */
export function closableFrom(end: Instant): Instant {
  return new Date(end.getTime() - EARLY_CLOSE_MINUTES * 60_000);
}
