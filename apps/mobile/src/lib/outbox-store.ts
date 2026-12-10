import { SQLiteStorage } from "expo-sqlite/kv-store";
import { keepDates, reviveDates, type OutboxItem, type OutboxStore } from "@okten/client";

/**
 * The outbox on the phone (default 69): one SQLite row per command. Photos are not in the row:
 * the row names a copy of the photo in the app's own folder.
 */
export class SqliteOutboxStore implements OutboxStore {
  private readonly db: SQLiteStorage;
  constructor(name = "okten-outbox") {
    this.db = new SQLiteStorage(name);
  }
  async list(): Promise<OutboxItem[]> {
    const keys = await this.db.getAllKeys();
    const rows = await this.db.multiGet(keys);
    return rows.flatMap(([, value]) => (value ? [reviveDates<OutboxItem>(value)] : []));
  }
  async put(item: OutboxItem): Promise<void> {
    await this.db.setItem(item.envelope.commandId, keepDates(item));
  }
  async remove(commandId: string): Promise<void> {
    await this.db.removeItem(commandId);
  }
}
