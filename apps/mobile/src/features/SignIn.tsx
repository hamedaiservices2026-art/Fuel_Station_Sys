import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { DEMO_PASSWORD, profiles } from "@okten/client/demo";
import { useBackend } from "../lib/app-context";
import { useT } from "../lib/i18n";
import { Button, Field, LangSwitch, Note, Txt } from "../ui/kit";
import { C } from "../ui/theme";
import { Wordmark } from "../ui/Wordmark";

/** The roles that work in this app (default 65); the demo lists only their accounts. */
export const PHONE_ROLES: ReadonlySet<string> = new Set(["driver", "station_supervisor"]);

/** Sign-in as the web app shows it on a phone: the indigo sign above, the white form below. */
export function SignIn() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const backend = useBackend();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  const signIn = async (c: string, p: string) => {
    setBusy(true);
    const me = await backend.signIn(c.trim(), p);
    setBusy(false);
    setWrong(!me);
    if (me) client.setQueryData(["me"], me);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.card }}
      contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={{
          backgroundColor: C.indigo,
          paddingTop: insets.top + 28,
          paddingHorizontal: 22,
          paddingBottom: 26,
          gap: 16,
        }}
      >
        <Wordmark sub={t("railSub")} />
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 16 }}>
        <LangSwitch />
        <Txt weight={700} kind="head" style={{ fontSize: 26, color: C.indigo }}>
          {t("signIn")}
        </Txt>
        {backend.mode === "demo" && <Note tone="info">{t("demoBannerApp")}</Note>}
        <Field
          label={t("userCode")}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="username"
        />
        <Field
          label={t("password")}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
        />
        {wrong && <Note tone="bad">{t("wrongSignIn")}</Note>}
        <Button
          tone="primary"
          label={t("signIn")}
          disabled={busy || !code || !password}
          onPress={() => void signIn(code, password)}
        />
        {backend.mode === "demo" && (
          <View style={{ gap: 8, marginTop: 8 }}>
            <Txt weight={600} style={{ fontSize: 13, color: C.mut }}>
              {t("demoAccounts")}
            </Txt>
            {profiles
              .filter((p) => PHONE_ROLES.has(p.role))
              .map((p) => (
                <Button
                  key={p.id}
                  small
                  tone="ghost"
                  label={`${p.code} · ${t(p.role)}`}
                  onPress={() => void signIn(p.code, DEMO_PASSWORD)}
                />
              ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
