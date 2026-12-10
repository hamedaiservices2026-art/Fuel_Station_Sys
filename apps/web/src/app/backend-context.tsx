import { createContext, useContext, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Outcome } from "@okten/gateway";
import type { Backend } from "../backend/types";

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

/**
 * Send one command. An accepted command refreshes every read; a refusal is kept to show next to
 * the form that sent it.
 */
export function useCommand(jobLink?: string) {
  const backend = useBackend();
  const client = useQueryClient();
  const [refusal, setRefusal] = useState<Extract<Outcome, { status: "refused" }> | null>(null);
  const mutation = useMutation({
    mutationFn: ({ type, payload }: { type: string; payload: unknown }) =>
      backend.send(type, payload, jobLink),
    onSuccess: async (outcome) => {
      if (outcome.status === "refused") setRefusal(outcome);
      else {
        setRefusal(null);
        await client.invalidateQueries();
      }
    },
  });
  return {
    send: (type: string, payload: unknown) => mutation.mutateAsync({ type, payload }),
    pending: mutation.isPending,
    refusal,
    error: mutation.error,
  };
}
