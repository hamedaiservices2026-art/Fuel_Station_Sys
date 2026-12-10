import type { Outcome } from "@okten/gateway";

/** A command as the phone made it: its id and time are chosen here, once (ADR 0012, ADR 0013). */
export interface Envelope {
  commandId: string;
  type: string;
  payload: unknown;
  issuedAt: string;
}

/**
 * A picked photo: the file itself in the browser, or the address of a copy kept in the native
 * app's own folder (a Blob cannot be stored on a phone's SQLite).
 */
export type PhotoData = Blob | { uri: string; name: string; type: string };

/** A photo a command names, kept until it is uploaded to that path. */
export interface PendingPhoto {
  path: string;
  file: PhotoData;
}

type Refused = Extract<Outcome, { status: "refused" }>;

export interface OutboxItem {
  envelope: Envelope;
  /** Whose item it is: the signed-in profile, or `link:<token>` for a Job link. */
  owner: string;
  jobLink?: string;
  /** What a refusal holds back: later items of the same request or shift wait for the person. */
  scope: string;
  photos: PendingPhoto[];
  /** Order of making, across restarts. */
  seq: number;
  /** The gateway's refusal, kept to show until the person dismisses it. */
  refusal?: Refused;
}

/** Where the items live: IndexedDB on the phone, memory in tests. Insert, replace, delete only. */
export interface OutboxStore {
  list(): Promise<OutboxItem[]>;
  put(item: OutboxItem): Promise<void>;
  remove(commandId: string): Promise<void>;
}

/** Thrown by a transport when the gateway or storage cannot be reached. */
export class OfflineError extends Error {
  constructor(message = "offline") {
    super(message);
    this.name = "OfflineError";
  }
}

export interface Transport {
  send(envelope: Envelope, jobLink?: string): Promise<Outcome>;
  upload(path: string, file: PhotoData): Promise<void>;
}

export type Submitted = Outcome | { status: "queued" };

export interface Outbox {
  /** Keep the command, then try to send everything waiting; the item's own answer, or queued. */
  submit(item: {
    envelope: Envelope;
    scope: string;
    jobLink?: string;
    photos?: PendingPhoto[];
  }): Promise<Submitted>;
  /** Send what is waiting, in order, until the signal drops. */
  flush(): Promise<void>;
  items(): Promise<OutboxItem[]>;
  /** Drop a refused item once the person has seen it. */
  dismiss(commandId: string): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export class MemoryOutboxStore implements OutboxStore {
  private readonly rows = new Map<string, OutboxItem>();
  async list() {
    return [...this.rows.values()];
  }
  async put(item: OutboxItem) {
    this.rows.set(item.envelope.commandId, item);
  }
  async remove(commandId: string) {
    this.rows.delete(commandId);
  }
}

/**
 * The phone's outbox (ADR 0013). Every offline-capable command is written here first, so a
 * closed app or a lost signal never loses it, then sent to the Command gateway in the order it
 * was made. A repeated commandId gets the gateway's first answer, so a retry is always safe.
 */
export function createOutbox(
  store: OutboxStore,
  transport: Transport,
  /** The signed-in profile id, or null when nobody is signed in. */
  currentOwner: () => string | null,
): Outbox {
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((l) => l());
  const answers = new Map<string, Outcome>();
  let running: Promise<void> | null = null;

  const sorted = async () => (await store.list()).sort((a, b) => a.seq - b.seq);

  async function sendAll(): Promise<void> {
    const me = currentOwner();
    const held = new Set<string>();
    for (const item of await sorted()) {
      const mine = item.jobLink ? true : item.owner === me;
      if (!mine) continue;
      if (item.refusal || held.has(item.scope)) {
        held.add(item.scope);
        continue;
      }
      let outcome: Outcome;
      try {
        for (const photo of item.photos) await transport.upload(photo.path, photo.file);
        if (item.photos.length > 0) await store.put({ ...item, photos: [] });
        outcome = await transport.send(item.envelope, item.jobLink);
      } catch (error) {
        if (error instanceof OfflineError) return;
        throw error;
      }
      if (outcome.status === "refused" && outcome.code === "unauthenticated") return;
      answers.set(item.envelope.commandId, outcome);
      if (outcome.status === "accepted") await store.remove(item.envelope.commandId);
      else {
        await store.put({ ...item, photos: [], refusal: outcome });
        held.add(item.scope);
      }
      changed();
    }
  }

  const flush = () => {
    running ??= sendAll().finally(() => {
      running = null;
    });
    return running;
  };

  return {
    async submit({ envelope, scope, jobLink, photos = [] }) {
      const all = await store.list();
      const seq = all.reduce((max, i) => Math.max(max, i.seq), 0) + 1;
      const owner = jobLink ? `link:${jobLink}` : (currentOwner() ?? "");
      await store.put({
        envelope,
        owner,
        scope,
        photos,
        seq,
        ...(jobLink ? { jobLink } : {}),
      });
      changed();
      // A flush already under way may have listed the items before this one: run once more.
      const wasRunning = running !== null;
      await flush();
      if (wasRunning && !answers.has(envelope.commandId)) await flush();
      const answer = answers.get(envelope.commandId);
      answers.delete(envelope.commandId);
      // Refused while the person waits: the form shows it, so the outbox need not keep it.
      if (answer?.status === "refused") {
        await store.remove(envelope.commandId);
        changed();
      }
      return answer ?? { status: "queued" };
    },
    flush,
    items: sorted,
    async dismiss(commandId) {
      await store.remove(commandId);
      changed();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
