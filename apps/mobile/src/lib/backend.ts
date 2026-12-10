import { Platform } from "react-native";
import { createSupabaseBackend, type Backend } from "@okten/client";
import { createDemoBackend } from "@okten/client/demo";
import { sessionStorage } from "./session-storage";
import { signal } from "./signal";

/**
 * With Supabase settings the app talks to the real project; without them it runs the demo on the
 * phone, with the same accounts and password as the web demo (default 73).
 */
export function makeBackend(): Backend {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  return url && key
    ? createSupabaseBackend(url, key, {
        storage: sessionStorage,
        isOffline: () => !signal.online(),
        deviceId: `native-${Platform.OS}`,
      })
    : createDemoBackend();
}
