import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./app/App";
import { BackendProvider } from "./app/backend-context";
import { LangProvider } from "./app/i18n";
import { createDemoBackend } from "./backend/demo/demo-backend";
import { createSupabaseBackend } from "./backend/supabase-backend";
import "./app/styles.css";

// With Supabase settings the app talks to the real project; without them it runs the demo.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const backend = url && key ? createSupabaseBackend(url, key) : createDemoBackend();
const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } },
});

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <LangProvider>
      <BackendProvider backend={backend}>
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>
      </BackendProvider>
    </LangProvider>
  </StrictMode>,
);
