/** The little SQL a Store needs; node-postgres in tests, a Deno driver in the Edge Function. */
export interface SqlClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface SqlDatabase extends SqlClient {
  /** Run `fn` in one transaction: commit if it resolves, roll back if it throws. */
  transaction<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T>;
}

const DATE_KEYS = new Set(["at", "neededBy", "dueAt", "slotAt", "dipAfterAt", "issuedAt"]);

/** JSON.parse that turns the date fields of stored events back into Dates. */
export function reviveDates<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value), (key, v) =>
    DATE_KEYS.has(key) && typeof v === "string" ? new Date(v) : v,
  ) as T;
}
