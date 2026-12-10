import { addDays, riyadhDate, type LocalDate } from "../shared/time";
import type { Instant, Litres } from "../shared/units";

export type MovementType = "delivery_in" | "sale" | "adjustment" | "correction";

/** One change to a Tank's Stock, signed: + into the tank, − out of it. */
export interface StockMovement {
  id: string;
  tankId: string;
  type: MovementType;
  litres: Litres;
  /** When the movement happened (for a delivery_in, the Dip after unloading). */
  at: Instant;
}

/** A movement with the Business day it belongs to and the day it is reported in. */
export interface PostedMovement extends StockMovement {
  businessDay: LocalDate;
  /** Equal to businessDay unless that day was locked, then the next open day. */
  postedDay: LocalDate;
}

/** A station's day boundaries and locks, built by the caller so the ledger never reads the clock. */
export interface DayCalendar {
  /** Riyadh wall-clock start of the Morning shift, "HH:MM". A Business day runs from here to the next. */
  morningStart: string;
  /** Days Management locked by hand. */
  lockedDays: ReadonlySet<LocalDate>;
  /** Every day up to and including this one has locked itself (48 hours after it ended). */
  lockedThrough?: LocalDate | null;
}

const isLockedDay = (day: LocalDate, calendar: DayCalendar) =>
  calendar.lockedDays.has(day) || (calendar.lockedThrough != null && day <= calendar.lockedThrough);

export function businessDayOf(at: Instant, calendar: Pick<DayCalendar, "morningStart">): LocalDate {
  const [hours = 0, minutes = 0] = calendar.morningStart.split(":").map(Number);
  return riyadhDate(new Date(at.getTime() - (hours * 60 + minutes) * 60_000));
}

const SIGN_RULES: Record<MovementType, (litres: Litres) => boolean> = {
  delivery_in: (litres) => litres > 0,
  sale: (litres) => litres <= 0,
  adjustment: () => true,
  correction: () => true,
};

/**
 * Give each movement its Business day, and the day it is reported in: a movement whose day is
 * locked posts to the next open day so no past report changes. Throws on a movement that breaks
 * the ledger's invariants (wrong sign for its type, fractional litres); callers build movements
 * from validated figures, so this is a programming error, not a user refusal.
 */
export function post(movements: readonly StockMovement[], calendar: DayCalendar): PostedMovement[] {
  return movements.map((movement) => {
    if (!Number.isInteger(movement.litres) || !SIGN_RULES[movement.type](movement.litres)) {
      throw new Error(`Invalid ${movement.type} of ${movement.litres} L (movement ${movement.id})`);
    }
    const businessDay = businessDayOf(movement.at, calendar);
    let postedDay = businessDay;
    while (isLockedDay(postedDay, calendar)) postedDay = addDays(postedDay, 1);
    return { ...movement, businessDay, postedDay };
  });
}

/** A Tank's Stock: the sum of its movements, optionally only those at or before `asOf`. */
export function stockOf(
  movements: readonly StockMovement[],
  tankId: string,
  asOf?: Instant,
): Litres {
  let total = 0;
  for (const movement of movements) {
    if (movement.tankId !== tankId) continue;
    if (asOf && movement.at.getTime() > asOf.getTime()) continue;
    total += movement.litres;
  }
  return total;
}

export type CoverStatus = "ok" | "order" | "low";

export interface DaysOfCover {
  /** Rounded to two decimals; null when the tank sold nothing, so cover is unlimited. */
  days: number | null;
  status: CoverStatus;
}

/** Below this many days the station is prompted to order. */
export const ORDER_PROMPT_DAYS = 2;
/** Below this many days it is a low-stock alert. */
export const LOW_STOCK_DAYS = 1.2;

/**
 * Days of cover = stock / average daily sales. Pass one figure per day of the last seven
 * (zero for a day without sales); the average is over the days given.
 */
export function daysOfCover(stock: Litres, lastSevenDaysSales: readonly Litres[]): DaysOfCover {
  const sold = lastSevenDaysSales.reduce((sum, litres) => sum + litres, 0);
  if (sold <= 0) return { days: null, status: "ok" };
  const days = stock / (sold / lastSevenDaysSales.length);
  const status: CoverStatus =
    days < LOW_STOCK_DAYS ? "low" : days < ORDER_PROMPT_DAYS ? "order" : "ok";
  return { days: Math.round(days * 100) / 100, status };
}
