import "../lib/polyfills";
import { useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { LexendDeca_400Regular } from "@expo-google-fonts/lexend-deca/400Regular";
import { LexendDeca_600SemiBold } from "@expo-google-fonts/lexend-deca/600SemiBold";
import { LexendDeca_700Bold } from "@expo-google-fonts/lexend-deca/700Bold";
import { NotoSansArabic_400Regular } from "@expo-google-fonts/noto-sans-arabic/400Regular";
import { NotoSansArabic_600SemiBold } from "@expo-google-fonts/noto-sans-arabic/600SemiBold";
import { NotoSansArabic_700Bold } from "@expo-google-fonts/noto-sans-arabic/700Bold";
import { NotoKufiArabic_700Bold } from "@expo-google-fonts/noto-kufi-arabic/700Bold";
import { View } from "react-native";
import { makeBackend } from "../lib/backend";
import { makeQueryClient, Providers } from "../lib/providers";

export default function RootLayout() {
  const [backend] = useState(makeBackend);
  const [client] = useState(makeQueryClient);
  // The web app's faces, bundled in the app so they work without a signal (see ui/theme.ts).
  const [fontsReady, fontError] = useFonts({
    LexendDeca_400Regular,
    LexendDeca_600SemiBold,
    LexendDeca_700Bold,
    NotoSansArabic_400Regular,
    NotoSansArabic_600SemiBold,
    NotoSansArabic_700Bold,
    NotoKufiArabic_700Bold,
  });
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: "#2e2156" }} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Providers backend={backend} client={client} appVersion={Constants.expoConfig?.version ?? ""}>
        <Stack screenOptions={{ headerShown: false }} />
      </Providers>
    </SafeAreaProvider>
  );
}
