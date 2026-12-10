import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ReadCache } from "@okten/client";
import type { Outcome } from "@okten/gateway";
import type { Backend } from "@okten/client";
import { OFFLINE_TYPES, scopeOf } from "@okten/client";
import { IdbOutboxStore } from "../offline/idb-store";
import { applyQueuedStep } from "@okten/client";
import {
  createOutbox,
  MemoryOutboxStore,
  OfflineError,
  type Outbox,
  type OutboxItem,
  type Submitted,
} from "@okten/client";
import { takePhotos } from "@okten/client";

const BackendContext = createContext<Backend | null>(null);

export function BackendProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  return <BackendContext.Provider value={backend}>{children}</BackendContext.Provider>;
}

export function useBackend(): Backend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error("useBackend outside BackendProvider");
  return backend;
}

export function useMe() {
  const backend = useBackend();
  return useQuery({ queryKey: ["me"], queryFn: () => backend.me() });
}

export function useCatalog() {
  const backend = useBackend();
  return useQuery({ queryKey: ["catalog"], queryFn: () => backend.catalog(), staleTime: Infinity });
}

export function useRequests() {
  const backend = useBackend();
  return useQuery({ queryKey: ["requests"], queryFn: () => backend.requests() });
}

export function useStock(stationId: string) {
  const backend = useBackend();
  return useQuery({ queryKey: ["stock", stationId], queryFn: () => backend.stock(stationId) });
}

type Refused = Extract<Outcome, { status: "refused" }>;

/** The query cache as the shared code reads it. */
const cacheOf = (client: QueryClient): ReadCache => ({
  get: (key) => client.getQueryData(key),
  set: (key, update) => client.setQueryData(key, update),
});

const outboxes = new WeakMap<Backend, Outbox>();

/**
 * The phone's outbox for this backend (ADR 0013). Against Supabase it lives in IndexedDB so it
 * outlasts a closed app; the demo keeps it in memory, like the rest of its data.
 */
export function outboxOf(backend: Backend): Outbox {
  let outbox = outboxes.get(backend);
  if (!outbox) {
    const store =
      backend.mode === "supabase" && typeof indexedDB !== "undefined"
        ? new IdbOutboxStore()
        : new MemoryOutboxStore();
    outbox = createOutbox(
      store,
      {
        send: (envelope, jobLink) => backend.submit(envelope, jobLink),
        // In the browser a shelved photo is always the picked file itself.
        upload: (path, file) =>
          file instanceof Blob
            ? backend.putPhoto(path, file)
            : Promise.reject(new Error("photo is not a file in this browser")),
      },
      () => backend.currentProfileId(),
    );
    outboxes.set(backend, outbox);
  }
  return outbox;
}

/** What is waiting in the outbox, kept fresh as it changes. */
export function useOutboxItems(): OutboxItem[] {
  const outbox = outboxOf(useBackend());
  const [items, setItems] = useState<OutboxItem[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => void outbox.items().then((list) => live && setItems(list));
    load();
    const stop = outbox.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [outbox]);
  return items;
}

/** Whether the browser thinks it has a signal. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener("online", notify);
      window.addEventListener("offline", notify);
      return () => {
        window.removeEventListener("online", notify);
        window.removeEventListener("offline", notify);
      };
    },
    () => navigator.onLine,
  );
}

/**
 * Send what waits in the outbox whenever there may be a signal: on start, when the browser comes
 * back online, when the app is brought to the front, and every 20 seconds while items wait.
 * A sent item refreshes every read.
 */
export function useOutboxSync() {
  const backend = useBackend();
  const client = useQueryClient();
  const outbox = outboxOf(backend);
  useEffect(() => {
    const flush = () =>
      void outbox
        .flush()
        .catch(() => {})
        .then(() => client.invalidateQueries());
    flush();
    const onVisible = () => document.visibilityState === "visible" && flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => {
      void outbox.items().then((items) => items.some((i) => !i.refusal) && flush());
    }, 20_000);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [outbox, client]);
}

/**
 * Send one command. Steps that work offline go through the phone's outbox (ADR 0013): with a
 * signal they are sent at once; without one they are kept, checked by the domain on the phone and
 * shown as waiting. Office steps need a signal. An accepted command refreshes every read; a
 * refusal is kept to show next to the form that sent it.
 */
export function useCommand(jobLink?: string) {
  const backend = useBackend();
  const client = useQueryClient();
  const [refusal, setRefusal] = useState<Refused | null>(null);
  const [queued, setQueued] = useState(false);
  const mutation = useMutation({
    mutationFn: async ({
      type,
      payload,
    }: {
      type: string;
      payload: unknown;
    }): Promise<Submitted> => {
      const envelope = {
        commandId: crypto.randomUUID(),
        type,
        payload,
        issuedAt: new Date().toISOString(),
      };
      if (!OFFLINE_TYPES.has(type)) {
        try {
          return await backend.submit(envelope, jobLink);
        } catch (error) {
          if (!(error instanceof OfflineError)) throw error;
          return {
            status: "refused",
            commandId: envelope.commandId,
            code: "needs_signal",
            message: "This step needs a signal",
          };
        }
      }
      const outbox = outboxOf(backend);
      const outcome = await outbox.submit({
        envelope,
        scope: scopeOf(type, payload),
        photos: takePhotos(payload),
        ...(jobLink ? { jobLink } : {}),
      });
      if (outcome.status !== "queued") return outcome;
      const local = applyQueuedStep(
        cacheOf(client),
        type,
        payload as Record<string, unknown>,
        jobLink,
      );
      if (local) {
        await outbox.dismiss(envelope.commandId);
        return local;
      }
      return outcome;
    },
    onSuccess: async (outcome) => {
      setQueued(outcome.status === "queued");
      if (outcome.status === "refused") setRefusal(outcome);
      else {
        setRefusal(null);
        if (outcome.status === "accepted") await client.invalidateQueries();
      }
    },
  });
  return {
    send: (type: string, payload: unknown) => mutation.mutateAsync({ type, payload }),
    pending: mutation.isPending,
    refusal,
    /** The last step was kept on this phone to send later. */
    queued,
    error: mutation.error,
  };
}
