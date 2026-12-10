import "../lib/polyfills";
import { useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { makeBackend } from "../lib/backend";
import { makeQueryClient, Providers } from "../lib/providers";

export default function RootLayout() {
  const [backend] = useState(makeBackend);
  const [client] = useState(makeQueryClient);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Providers backend={backend} client={client} appVersion={Constants.expoConfig?.version ?? ""}>
        <Stack screenOptions={{ headerShown: false }} />
      </Providers>
    </SafeAreaProvider>
  );
}
