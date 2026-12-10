import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Outcome } from "@okten/gateway";
import {
  applyQueuedStep,
  createOutbox,
  MemoryOutboxStore,
  OFFLINE_TYPES,
  OfflineError,
  scopeOf,
  takePhotos,
  type Backend,
  type OpenShift,
  type Outbox,
  type OutboxItem,
  type ReadCache,
  type Submitted,
} from "@okten/client";
import { SqliteOutboxStore } from "./outbox-store";
import { forgetPhoto, readPhoto } from "./photos";
import { signal } from "./signal";

type Refused = Extract<Outcome, { status: "refused" }>;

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

export function useOpenShift(stationId: string) {
  const backend = useBackend();
  return useQuery<OpenShift>({
    queryKey: ["openShift", stationId],
    queryFn: () => backend.openShift(stationId),
  });
}

/** The query cache as the shared code reads it. */
const cacheOf = (client: QueryClient): ReadCache => ({
  get: (key) => client.getQueryData(key),
  set: (key, update) => client.setQueryData(key, update),
});

const outboxes = new WeakMap<Backend, Outbox>();

/**
 * The phone's outbox for this backend (ADR 0013). Against Supabase it lives in SQLite so it
 * outlasts a closed app; the demo keeps it in memory, like the rest of its data.
 */
export function outboxOf(backend: Backend): Outbox {
  let outbox = outboxes.get(backend);
  if (!outbox) {
    const store = backend.mode === "supabase" ? new SqliteOutboxStore() : new MemoryOutboxStore();
    outbox = createOutbox(
      store,
      {
        send: (envelope, jobLink) => backend.submit(envelope, jobLink),
        upload: async (path, file) => {
          await backend.putPhoto(path, await readPhoto(file));
          forgetPhoto(file);
        },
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

/**
 * Send what waits in the outbox whenever there may be a signal (default 71): on start, when the
 * network comes back, when the app comes to the front, and every 20 seconds while items wait.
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
    const stopSignal = signal.subscribe(() => signal.online() && flush());
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") flush();
    });
    const timer = setInterval(() => {
      void outbox.items().then((items) => items.some((i) => !i.refusal) && flush());
    }, 20_000);
    return () => {
      stopSignal();
      foreground.remove();
      clearInterval(timer);
    };
  }, [outbox, client]);
}

/**
 * Send one command. Steps that work offline go through the phone's outbox (ADR 0013): with a
 * signal they are sent at once; without one they are kept, checked by the domain on the phone and
 * shown as waiting. Other steps need a signal. An accepted command refreshes every read; a refusal
 * is kept to show next to the form that sent it.
 */
export function useCommand() {
  const backend = useBackend();
  const client = useQueryClient();
  const [refusal, setRefusal] = useState<Refused | null>(null);
  const [queued, setQueued] = useState(false);
  const mutation = useMutation({
    mutationFn: async ({ type, payload }: { type: string; payload: unknown }) => {
      const envelope = {
        commandId: globalThis.crypto.randomUUID(),
        type,
        payload,
        issuedAt: new Date().toISOString(),
      };
      if (!OFFLINE_TYPES.has(type)) {
        try {
          return await backend.submit(envelope);
        } catch (error) {
          if (!(error instanceof OfflineError)) throw error;
          const refused: Refused = {
            status: "refused",
            commandId: envelope.commandId,
            code: "needs_signal",
            message: "This step needs a signal",
          };
          return refused;
        }
      }
      const outbox = outboxOf(backend);
      const outcome: Submitted = await outbox.submit({
        envelope,
        scope: scopeOf(type, payload),
        photos: takePhotos(payload),
      });
      if (outcome.status !== "queued") return outcome;
      const local = applyQueuedStep(
        cacheOf(client),
        type,
        payload as Record<string, unknown>,
        undefined,
      );
      if (local) {
        await outbox.dismiss(envelope.commandId);
        return local;
      }
      return outcome;
    },
    onSuccess: async (outcome: Submitted) => {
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
