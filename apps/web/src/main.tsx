import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { App } from "./app/App";
import { BackendProvider } from "./app/backend-context";
import { LangProvider } from "./app/i18n";
import { createDemoBackend } from "./backend/demo/demo-backend";
import { createSupabaseBackend } from "./backend/supabase-backend";
import { KEPT_FOR_MS, keptReadsPersister } from "./offline/kept-reads";
// Okten's site faces, bundled so the installed app has them with no signal.
import "@fontsource/lexend-deca/latin-400.css";
import "@fontsource/lexend-deca/latin-500.css";
import "@fontsource/lexend-deca/latin-600.css";
import "@fontsource/lexend-deca/latin-700.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "@fontsource/noto-sans-arabic/arabic-600.css";
import "@fontsource/noto-sans-arabic/arabic-700.css";
import "@fontsource/noto-kufi-arabic/arabic-600.css";
import "@fontsource/noto-kufi-arabic/arabic-700.css";
import "./app/styles.css";

// With Supabase settings the app talks to the real project; without them it runs the demo.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const backend = url && key ? createSupabaseBackend(url, key) : createDemoBackend();
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: true, retry: 1, gcTime: KEPT_FOR_MS },
  },
});

// Against Supabase the phone keeps the last reads (ADR 0013); the demo starts fresh each time.
const app =
  backend.mode === "supabase" && typeof indexedDB !== "undefined" ? (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: keptReadsPersister(),
        maxAge: KEPT_FOR_MS,
        buster: __APP_VERSION__,
      }}
    >
      <App />
    </PersistQueryClientProvider>
  ) : (
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  );

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <LangProvider>
      <BackendProvider backend={backend}>{app}</BackendProvider>
    </LangProvider>
  </StrictMode>,
);
