import { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import type { Profile } from "@okten/client";
import { outboxOf, useBackend, useOutboxItems } from "../lib/app-context";
import { useT } from "../lib/i18n";
import { useOnline } from "../lib/signal";
import { GaugeMark, Icon, Keyline } from "./brand";
import { Button, LangSwitch, Pill, s as kit, Txt } from "./kit";
import { C, R } from "./theme";

/**
 * The phone shell's top bar, as in the web app on a phone: the gauge mark and the screen's name on
 * indigo, and an account button that opens who is signed in, the language and sign out. Under it,
 * the strip of what waits to send.
 */
export function TopBar({ me, title }: { me: Profile; title: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const backend = useBackend();
  const client = useQueryClient();
  const items = useOutboxItems();
  const [open, setOpen] = useState(false);
  const unsent = items.filter((i) => !i.refusal).length;

  const signOut = async () => {
    await backend.signOut();
    // As the web app: keep the "me" query that Home watches, so setting it to null shows sign-in.
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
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
    <View>
      <View style={[st.bar, { paddingTop: Math.max(8, insets.top) }]}>
        <GaugeMark size={30} />
        <Txt weight={700} kind="head" numberOfLines={2} style={st.title}>
          {title}
        </Txt>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${me.code} · ${t(me.role)}`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={[st.iconbtn, open && { backgroundColor: C.teal, borderColor: C.teal }]}
        >
          <Icon name="user" color={open ? C.indigo : "#fff"} />
        </Pressable>
      </View>
      {open && (
        <View style={st.account}>
          <View style={kit.row}>
            <View style={{ flexShrink: 1 }}>
              <Txt weight={600} kind="latin" style={{ color: "#fff", fontSize: 16 }}>
                {me.code}
              </Txt>
              <Txt style={{ color: C.onIndigoMut, fontSize: 14 }}>{t(me.role)}</Txt>
            </View>
          </View>
          <LangSwitch onIndigo />
          <Pressable accessibilityRole="button" onPress={askSignOut} style={st.out}>
            <Icon name="out" color="#fff" size={20} />
            <Txt weight={600} style={{ color: "#fff", fontSize: 15 }}>
              {t("signOut")}
            </Txt>
          </Pressable>
        </View>
      )}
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
  if (hasSignal && items.length === 0 && !demo) return null;

  return (
    <View testID="outbox" style={st.strip}>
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
            <Icon name="signal" size={18} color={C.mut} />
            <Txt style={{ fontSize: 13.5, color: C.mut, flexShrink: 1 }}>
              {t("simulateNoSignal")}
            </Txt>
          </View>
          <Switch
            accessibilityLabel={t("simulateNoSignal")}
            value={!demo.online}
            trackColor={{ true: C.bad, false: C.line2 }}
            thumbColor="#fff"
            onValueChange={async (off) => {
              demo.online = !off;
              rerender((n) => n + 1);
              if (demo.online) await flush();
            }}
          />
        </View>
      )}
      {open && items.length > 0 && (
        <View style={[kit.card, { boxShadow: "0 18px 40px -12px rgba(29, 24, 56, 0.35)" }]}>
          {items.map((i) => (
            <View key={i.envelope.commandId} style={kit.row}>
              <Txt weight={600} style={{ flexShrink: 1 }}>
                {t(i.envelope.type)}
              </Txt>
              {i.refusal ? (
                <View style={{ gap: 4, flexShrink: 1 }}>
                  <Txt style={{ color: C.bad, fontSize: 14 }}>
                    {t(i.refusal.code) === i.refusal.code ? i.refusal.message : t(i.refusal.code)}
                  </Txt>
                  <Button
                    small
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

/**
 * The fixed indigo tab bar at the bottom of the station's phone; the current tab is a teal plate
 * with the sign keyline. Drivers have one screen and no bar.
 */
export function TabBar<K extends string>({
  tabs,
  current,
  onChange,
}: {
  tabs: readonly { key: K; label: string; icon: string }[];
  current: K;
  onChange: (key: K) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={[st.nav, { paddingBottom: 6 + insets.bottom }]}>
      {tabs.map((tab) => {
        const on = tab.key === current;
        const inside = (
          <>
            <Icon name={tab.icon} color={on ? C.indigo : "#fff"} />
            <Txt
              weight={600}
              numberOfLines={2}
              style={[st.tabText, { color: on ? C.indigo : "#fff" }]}
            >
              {tab.label}
            </Txt>
          </>
        );
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(tab.key)}
            style={{ flex: 1 }}
          >
            {on ? (
              <Keyline bg={C.teal} radius={R.sm} style={st.tab} inner={st.tabInner}>
                {inside}
              </Keyline>
            ) : (
              <View style={[st.tab, st.tabInner]}>{inside}</View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  bar: {
    backgroundColor: C.indigo,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 8,
    paddingStart: 14,
    paddingEnd: 10,
    minHeight: 64,
  },
  title: { color: "#fff", fontSize: 17, flex: 1 },
  iconbtn: {
    width: 44,
    height: 44,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.indigo3,
    alignItems: "center",
    justifyContent: "center",
  },
  account: {
    backgroundColor: C.indigo,
    borderTopWidth: 1,
    borderColor: C.indigo3,
    padding: 14,
    gap: 12,
  },
  out: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.indigo3,
    paddingHorizontal: 12,
    alignSelf: "flex-start",
  },
  strip: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 6,
    backgroundColor: C.bg,
    borderBottomWidth: 1,
    borderColor: C.line,
  },
  nav: {
    flexDirection: "row",
    backgroundColor: C.indigo,
    paddingTop: 6,
    paddingHorizontal: 6,
    gap: 4,
    boxShadow: "0 -6px 18px -8px rgba(29, 24, 56, 0.4)",
  },
  tab: { minHeight: 54 },
  tabInner: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  tabText: { fontSize: 11.5, lineHeight: 14, textAlign: "center" },
});
