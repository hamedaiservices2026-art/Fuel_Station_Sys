import { RIYADH_OFFSET_MINUTES, type Instant } from "./units";

/** A calendar date in Riyadh, "YYYY-MM-DD". */
export type LocalDate = string;

/** The Riyadh calendar date of an instant. */
export function riyadhDate(at: Instant): LocalDate {
  return new Date(at.getTime() + RIYADH_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** Add whole days to a LocalDate. */
export function addDays(date: LocalDate, days: number): LocalDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The instant of a Riyadh wall-clock time ("HH:MM") on a LocalDate. */
export function riyadhInstant(date: LocalDate, time: string): Instant {
  return new Date(`${date}T${time}:00+03:00`);
}
