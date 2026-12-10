import { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import type { Profile } from "@okten/client";
import { outboxOf, useBackend, useOutboxItems } from "../lib/app-context";
import { useT } from "../lib/i18n";
import { useOnline } from "../lib/signal";
import { Button, C, LangSwitch, Pill, s as kit } from "./kit";

/** The bar on every signed-in screen: who is signed in, what waits to send, language, sign out. */
export function TopBar({ me }: { me: Profile }) {
  const t = useT();
  const backend = useBackend();
  const client = useQueryClient();
  const items = useOutboxItems();
  const unsent = items.filter((i) => !i.refusal).length;

  const signOut = async () => {
    await backend.signOut();
    client.clear();
    client.setQueryData(["me"], null);
  };
  const askSignOut = () =>
    unsent > 0
      ? Alert.alert(t("signOut"), t("signOutUnsent"), [
          { text: t("cancel"), style: "cancel" },
          { text: t("signOut"), style: "destructive", onPress: () => void signOut() },
        ])
      : void signOut();

  return (
    <View style={st.bar}>
      <View style={kit.row}>
        <Text style={st.brand}>OKTEN</Text>
        <Text style={st.who}>
          {me.code} · {t(me.role)}
        </Text>
        <Pressable accessibilityRole="button" onPress={askSignOut}>
          <Text style={st.link}>{t("signOut")}</Text>
        </Pressable>
      </View>
      <View style={kit.row}>
        <LangSwitch />
      </View>
      <OutboxBar />
    </View>
  );
}

/**
 * What the phone still has to send (ADR 0013): the count, the steps the gateway refused when they
 * arrived (each with its reason, to redo and dismiss), and in the demo a switch that pretends the
 * signal is gone.
 */
export function OutboxBar() {
  const t = useT();
  const backend = useBackend();
  const client = useQueryClient();
  const online = useOnline();
  const items = useOutboxItems();
  const [open, setOpen] = useState(false);
  const [, rerender] = useState(0);
  const outbox = outboxOf(backend);
  const waiting = items.filter((i) => !i.refusal);
  const refused = items.filter((i) => i.refusal);
  const demo = backend.demoNetwork;
  const hasSignal = online && (demo?.online ?? true);
  const flush = async () => {
    await outbox.flush().catch(() => {});
    await client.invalidateQueries();
  };

  return (
    <View testID="outbox" style={st.outbox}>
      <View style={[kit.row, { justifyContent: "flex-start", flexWrap: "wrap" }]}>
        {!hasSignal && <Pill tone="bad" label={t("noSignal")} />}
        {waiting.length > 0 && (
          <Pressable onPress={() => setOpen(!open)}>
            <Pill tone="warn" label={`${t("waitingToSend")}: ${waiting.length}`} />
          </Pressable>
        )}
        {refused.length > 0 && (
          <Pressable onPress={() => setOpen(!open)}>
            <Pill tone="bad" label={`${t("refusedOnSend")}: ${refused.length}`} />
          </Pressable>
        )}
      </View>
      {demo && (
        <View style={kit.row}>
          <Text style={st.whiteSm}>{t("simulateNoSignal")}</Text>
          <Switch
            accessibilityLabel={t("simulateNoSignal")}
            value={!demo.online}
            onValueChange={async (off) => {
              demo.online = !off;
              rerender((n) => n + 1);
              if (demo.online) await flush();
            }}
          />
        </View>
      )}
      {open && items.length > 0 && (
        <View style={kit.card}>
          {items.map((i) => (
            <View key={i.envelope.commandId} style={kit.row}>
              <Text style={kit.tx}>{t(i.envelope.type)}</Text>
              {i.refusal ? (
                <View style={{ gap: 4, flexShrink: 1 }}>
                  <Text style={[kit.tx, { color: C.bad }]}>
                    {t(i.refusal.code) === i.refusal.code ? i.refusal.message : t(i.refusal.code)}
                  </Text>
                  <Button
                    tone="ghost"
                    label={t("dismiss")}
                    onPress={() => void outbox.dismiss(i.envelope.commandId).then(flush)}
                  />
                </View>
              ) : (
                <Pill tone="warn" label={t("waiting")} />
              )}
            </View>
          ))}
          {waiting.length > 0 && <Button label={t("sendNow")} onPress={() => void flush()} />}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  bar: { backgroundColor: C.navy, padding: 12, gap: 8 },
  brand: { color: "#fff", fontWeight: "800", letterSpacing: 3, fontSize: 16 },
  who: { color: "#fff", fontSize: 13, flexShrink: 1 },
  link: { color: "#fff", textDecorationLine: "underline", fontSize: 13 },
  outbox: { gap: 6 },
  whiteSm: { color: "#fff", fontSize: 13 },
});
