/** How long a phone keeps the last answers it loaded (ADR 0013). */
export const KEPT_FOR_MS = 7 * 24 * 3_600_000;

/** JSON that keeps Dates as Dates (the domain compares them), tagged so plain text stays text. */
export function keepDates(data: unknown): string {
  return JSON.stringify(data, function (this: Record<string, unknown>, key, value: unknown) {
    const raw = this[key];
    return raw instanceof Date ? { $date: raw.toISOString() } : value;
  });
}

export function reviveDates<T>(text: string): T {
  return JSON.parse(text, (_key, value: unknown) =>
    value !== null &&
    typeof value === "object" &&
    Object.keys(value).length === 1 &&
    typeof (value as { $date?: unknown }).$date === "string"
      ? new Date((value as { $date: string }).$date)
      : value,
  ) as T;
}
