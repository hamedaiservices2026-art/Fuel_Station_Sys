import { useState } from "react";
import { Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { DEMO_PASSWORD, profiles } from "@okten/client/demo";
import { useBackend } from "../lib/app-context";
import { useT } from "../lib/i18n";
import { Button, C, Card, Field, H, LangSwitch, Note, Screen, s, T } from "../ui/kit";

/** The roles that work in this app (default 65); the demo lists only their accounts. */
export const PHONE_ROLES: ReadonlySet<string> = new Set(["driver", "station_supervisor"]);

export function SignIn() {
  const t = useT();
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
    <Screen>
      <View style={[s.row, { marginTop: 12 }]}>
        <Text style={{ fontSize: 24, fontWeight: "800", letterSpacing: 3, color: C.navy }}>
          OKTEN
        </Text>
      </View>
      <LangSwitch />
      <Card>
        <H>{t("signIn")}</H>
        {backend.mode === "demo" && <Note tone="info">{t("demoBanner")}</Note>}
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
          label={t("signIn")}
          disabled={busy || !code || !password}
          onPress={() => void signIn(code, password)}
        />
      </Card>
      {backend.mode === "demo" && (
        <Card>
          <T muted>{t("demoAccounts")}</T>
          {profiles
            .filter((p) => PHONE_ROLES.has(p.role))
            .map((p) => (
              <Button
                key={p.id}
                tone="ghost"
                label={`${p.code} · ${t(p.role)}`}
                onPress={() => void signIn(p.code, DEMO_PASSWORD)}
              />
            ))}
        </Card>
      )}
    </Screen>
  );
}
