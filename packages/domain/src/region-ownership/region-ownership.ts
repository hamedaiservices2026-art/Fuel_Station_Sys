import { riyadhDate, type LocalDate } from "../shared/time";
import type { Instant } from "../shared/units";

/** One row of `region_owners`: a normal assignment, or a dated Vacation cover. Dates are inclusive. */
export interface RegionOwnerRow {
  regionId: string;
  profileId: string;
  fromDate: LocalDate;
  toDate: LocalDate | null;
  isCover: boolean;
}

const activeOn = (row: RegionOwnerRow, day: LocalDate) =>
  row.fromDate <= day && (row.toDate === null || day <= row.toDate);

/** The Region owner at `at`: an active Vacation cover wins over the normal assignment. */
export function ownerOf(
  regionId: string,
  at: Instant,
  assignments: readonly RegionOwnerRow[],
): string | null {
  const day = riyadhDate(at);
  let best: RegionOwnerRow | null = null;
  for (const row of assignments) {
    if (row.regionId !== regionId || !activeOn(row, day)) continue;
    if (!best || rank(row) > rank(best)) best = row;
  }
  return best?.profileId ?? null;
}

/** The Regions a Movement supervisor owns at `at`, sorted by id. */
export function regionsOwnedBy(
  profileId: string,
  at: Instant,
  assignments: readonly RegionOwnerRow[],
): string[] {
  const regionIds = new Set(assignments.map((row) => row.regionId));
  return [...regionIds].filter((id) => ownerOf(id, at, assignments) === profileId).sort();
}

// A cover beats an assignment; among equals, the one that started later wins.
const rank = (row: RegionOwnerRow) => `${row.isCover ? 1 : 0}${row.fromDate}`;
