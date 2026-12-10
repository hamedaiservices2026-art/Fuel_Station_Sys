import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { KEPT_FOR_MS, type Backend } from "@okten/client";
import type { Lang } from "@okten/i18n";
import { BackendProvider } from "./app-context";
import { LangProvider } from "./i18n";
import { keptReadsPersister } from "./kept-reads";

export function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: 1, gcTime: KEPT_FOR_MS } } });
}

/**
 * Everything a screen needs around it: the language, the backend and the query cache. Against
 * Supabase the phone keeps the last reads (ADR 0013); the demo starts fresh each time.
 */
export function Providers({
  backend,
  client,
  appVersion,
  lang,
  children,
}: {
  backend: Backend;
  client: QueryClient;
  appVersion: string;
  /** Fixed in tests; otherwise the phone's choice. */
  lang?: Lang;
  children: ReactNode;
}) {
  return (
    <LangProvider {...(lang ? { initial: lang } : {})}>
      <BackendProvider backend={backend}>
        {backend.mode === "supabase" ? (
          <PersistQueryClientProvider
            client={client}
            persistOptions={{
              persister: keptReadsPersister(),
              maxAge: KEPT_FOR_MS,
              buster: appVersion,
            }}
          >
            {children}
          </PersistQueryClientProvider>
        ) : (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )}
      </BackendProvider>
    </LangProvider>
  );
}
