import { del, get, set, createStore } from "idb-keyval";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { keepDates, reviveDates } from "@okten/client";

export { KEPT_FOR_MS } from "@okten/client";

/**
 * The phone keeps the last answer of every read in IndexedDB, so the app opens with data and
 * shows it without a signal. The cache is dropped when the app's version changes.
 */
export function keptReadsPersister() {
  const db = createStore("okten-reads", "cache");
  return createAsyncStoragePersister({
    storage: {
      getItem: (key) => get<string>(key, db).then((v) => v ?? null),
      setItem: (key, value) => set(key, value, db),
      removeItem: (key) => del(key, db),
    },
    throttleTime: 1_000,
    serialize: keepDates,
    deserialize: reviveDates,
  });
}
