/** Whole litres. Stock, readings and loads are always whole numbers (brief: "liters, whole numbers"). */
export type Litres = number;

/** Money in halalas (1 SAR = 100 halalas), always an integer so sums never drift. */
export type Halalas = number;

/** A moment in time. Domain functions never read the clock; the caller passes `now`. */
export type Instant = Date;

/** Okten works in Riyadh time, which is UTC+3 all year (no daylight saving). */
export const RIYADH_OFFSET_MINUTES = 180;
