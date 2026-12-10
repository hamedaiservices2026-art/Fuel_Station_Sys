import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Outcome } from "@okten/gateway";
import type {
  Backend,
  Catalog,
  DriverRow,
  JobView,
  OpenShift,
  Profile,
  RequestRow,
} from "../backend/types";
import { OFFLINE_TYPES, scopeOf } from "../offline/commands";
import { IdbOutboxStore } from "../offline/idb-store";
import { actorOf, applyLocally, patchJobView } from "../offline/local";
import {
  createOutbox,
  MemoryOutboxStore,
  OfflineError,
  type Outbox,
  type OutboxItem,
  type Submitted,
} from "../offline/outbox";
import { takePhotos } from "../offline/photos";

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
        upload: (path, file) => backend.putPhoto(path, file),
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

/** Show a queued step on this phone at once: the same domain rules, or the refusal they give. */
function applyQueued(
  client: QueryClient,
  type: string,
  payload: Record<string, unknown>,
  jobLink: string | undefined,
): Refused | null {
  if (jobLink) {
    client.setQueryData<JobView | null>(["job", jobLink], (view) =>
      view ? patchJobView(view, type, payload) : view,
    );
    return null;
  }
  const rows = client.getQueryData<RequestRow[]>(["requests"]);
  const catalog = client.getQueryData<Catalog>(["catalog"]);
  const me = client.getQueryData<Profile | null>(["me"]) ?? null;
  const actor = actorOf(me);
  if (rows && catalog && actor) {
    const result = applyLocally(rows, type, payload, {
      actor,
      catalog,
      drivers: client.getQueryData<DriverRow[]>(["drivers"]) ?? [],
      carrierId: me?.carrierId ?? null,
      now: new Date(),
    });
    if (!result.ok) return result.refusal;
    client.setQueryData(["requests"], result.rows);
  }
  if (type === "SaveShiftDraft" || type === "CloseShift") {
    const stationId = String(payload.stationId);
    client.setQueryData<OpenShift>(["openShift", stationId], (open) =>
      open
        ? type === "CloseShift"
          ? { ...open, closedWaiting: true }
          : { ...open, draft: payload.draft as OpenShift["draft"] }
        : open,
    );
  }
  return null;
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
      const local = applyQueued(client, type, payload as Record<string, unknown>, jobLink);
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
