import { createStore, del, set, values, type UseStore } from "idb-keyval";
import type { OutboxItem, OutboxStore } from "@okten/client";

/** The outbox on the phone: one IndexedDB row per command, photos (Blobs) included. */
export class IdbOutboxStore implements OutboxStore {
  private readonly db: UseStore;
  constructor(name = "okten-outbox") {
    this.db = createStore(name, "items");
  }
  list() {
    return values<OutboxItem>(this.db);
  }
  put(item: OutboxItem) {
    return set(item.envelope.commandId, item, this.db);
  }
  remove(commandId: string) {
    return del(commandId, this.db);
  }
}
