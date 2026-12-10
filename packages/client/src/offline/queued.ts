import type { Outcome } from "@okten/gateway";
import type { Catalog, DriverRow, JobView, OpenShift, Profile, RequestRow } from "../types";
import { actorOf, applyLocally, patchJobView } from "./local";

type Refused = Extract<Outcome, { status: "refused" }>;

/**
 * The reads an app keeps, by the same keys in the web app and the native app: what a queued step
 * needs to read and change. Each app hands over its query cache.
 */
export interface ReadCache {
  get<T>(key: readonly unknown[]): T | undefined;
  set<T>(key: readonly unknown[], update: (old: T | undefined) => T | undefined): void;
}

/**
 * Show a queued step on this phone at once: the same domain rules, or the refusal they give
 * (ADR 0013). A Job link step changes that link's page; a request step changes the request rows;
 * a shift draft or close changes the open shift.
 */
export function applyQueuedStep(
  cache: ReadCache,
  type: string,
  payload: Record<string, unknown>,
  jobLink: string | undefined,
  now: Date = new Date(),
): Refused | null {
  if (jobLink) {
    cache.set<JobView | null>(["job", jobLink], (view) =>
      view ? patchJobView(view, type, payload) : view,
    );
    return null;
  }
  const rows = cache.get<RequestRow[]>(["requests"]);
  const catalog = cache.get<Catalog>(["catalog"]);
  const me = cache.get<Profile | null>(["me"]) ?? null;
  const actor = actorOf(me);
  if (rows && catalog && actor) {
    const result = applyLocally(rows, type, payload, {
      actor,
      catalog,
      drivers: cache.get<DriverRow[]>(["drivers"]) ?? [],
      carrierId: me?.carrierId ?? null,
      now,
    });
    if (!result.ok) return result.refusal;
    cache.set(["requests"], () => result.rows);
  }
  if (type === "SaveShiftDraft" || type === "CloseShift") {
    const stationId = String(payload.stationId);
    cache.set<OpenShift>(["openShift", stationId], (open) =>
      open
        ? type === "CloseShift"
          ? { ...open, closedWaiting: true }
          : { ...open, draft: payload.draft as OpenShift["draft"] }
        : open,
    );
  }
  return null;
}

/** A read cache in a Map, for tests and for code that runs without a query client. */
export function mapCache(entries: [readonly unknown[], unknown][] = []): ReadCache {
  const map = new Map(entries.map(([k, v]) => [JSON.stringify(k), v]));
  return {
    get: <T>(key: readonly unknown[]) => map.get(JSON.stringify(key)) as T | undefined,
    set: <T>(key: readonly unknown[], update: (old: T | undefined) => T | undefined) => {
      map.set(JSON.stringify(key), update(map.get(JSON.stringify(key)) as T | undefined));
    },
  };
}
