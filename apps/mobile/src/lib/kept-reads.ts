import { SQLiteStorage } from "expo-sqlite/kv-store";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { keepDates, reviveDates } from "@okten/client";

/**
 * The phone keeps the last answer of every read in SQLite, so the app opens with data and shows
 * it without a signal (ADR 0013, default 69).
 */
export function keptReadsPersister() {
  const db = new SQLiteStorage("okten-reads");
  return createAsyncStoragePersister({
    storage: {
      getItem: (key) => db.getItem(key),
      setItem: (key, value) => db.setItem(key, value),
      removeItem: (key) => db.removeItem(key),
    },
    throttleTime: 1_000,
    serialize: keepDates,
    deserialize: reviveDates,
  });
}
