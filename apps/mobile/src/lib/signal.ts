import NetInfo from "@react-native-community/netinfo";
import { useSyncExternalStore } from "react";

/** Whether the phone has a network (default 71). Until NetInfo answers, assume it has. */
let online = true;
const listeners = new Set<() => void>();

NetInfo.addEventListener((state) => {
  const now = state.isConnected !== false && state.isInternetReachable !== false;
  if (now === online) return;
  online = now;
  listeners.forEach((l) => l());
});

export const signal = {
  online: () => online,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useOnline(): boolean {
  return useSyncExternalStore(signal.subscribe, signal.online);
}
