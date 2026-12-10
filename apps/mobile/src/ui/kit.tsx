import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Outcome } from "@okten/gateway";
import { LANGS, useLang, useT } from "../lib/i18n";

/** The web app's colours, so both apps look like one product. */
export const C = {
  navy: "#0d2240",
  acc: "#f26b1d",
  bg: "#f2f4f8",
  card: "#ffffff",
  tx: "#0f1b2d",
  mut: "#667085",
  bd: "#e4e8ee",
  ok: "#12a150",
  bad: "#d92d20",
  warn: "#c27803",
  info: "#2563eb",
};

export function Screen({ children, header }: { children: ReactNode; header?: ReactNode }) {
  return (
    <SafeAreaView style={s.screen} edges={["top", "left", "right"]}>
      {header}
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View style={s.card} testID={testID}>
      {children}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={s.row}>{children}</View>;
}

export function H({ children }: { children: ReactNode }) {
  return <Text style={s.h}>{children}</Text>;
}

export function T({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={muted ? s.mut : s.tx}>{children}</Text>;
}

/** Numbers stay Western digits and left to right in every language. */
export function Num({ children }: { children: ReactNode }) {
  return <Text style={[s.tx, s.num]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  tone = "acc",
  disabled,
}: {
  label: string;
  onPress: () => void;
  tone?: "acc" | "ghost" | "bad";
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        tone === "acc" ? s.btnAcc : tone === "bad" ? s.btnBad : s.btnGhost,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={tone === "ghost" ? s.btnGhostText : s.btnText}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={s.field}>
      <Text style={s.mut}>{label}</Text>
      <TextInput accessibilityLabel={label} style={s.input} {...input} />
    </View>
  );
}

export function Note({ tone, children }: { tone: "info" | "bad" | "ok"; children: ReactNode }) {
  const color = tone === "bad" ? C.bad : tone === "ok" ? C.ok : C.info;
  return (
    <View
      accessibilityRole={tone === "bad" ? "alert" : "text"}
      style={[s.note, { borderColor: color }]}
    >
      <Text style={[s.tx, { color }]}>{children}</Text>
    </View>
  );
}

export function Pill({ tone, label }: { tone: keyof typeof C; label: string }) {
  return (
    <View style={[s.pill, { backgroundColor: C[tone] }]}>
      <Text style={s.pillText}>{label}</Text>
    </View>
  );
}

const STATUS_TONE: Record<string, keyof typeof C> = {
  new: "info",
  taken: "info",
  approved: "info",
  assigned: "warn",
  accepted: "warn",
  in_transit: "warn",
  delivered: "warn",
  completed: "ok",
  variance: "bad",
  rejected: "bad",
  not_delivered: "bad",
  cancelled: "mut",
};

export function StatusPill({ status }: { status: string }) {
  const t = useT();
  return <Pill tone={STATUS_TONE[status] ?? "mut"} label={t(status)} />;
}

export function Loading() {
  return <ActivityIndicator color={C.navy} style={{ margin: 24 }} />;
}

/** A refused command, in the person's language where the code is known. */
export function RefusalNote({
  refusal,
}: {
  refusal: Extract<Outcome, { status: "refused" }> | null;
}) {
  const t = useT();
  if (!refusal) return null;
  const details = Array.isArray(refusal.details)
    ? (refusal.details as { code?: string }[]).map((d) => t(d.code ?? "")).filter(Boolean)
    : [];
  const reason = t(refusal.code) === refusal.code ? refusal.message : t(refusal.code);
  return (
    <Note tone="bad">
      {t("refused")}: {reason}
      {details.length > 0 ? `\n${[...new Set(details)].join("، ")}` : ""}
    </Note>
  );
}

/** A step kept on this phone to send later (ADR 0013). */
export function QueuedNote({ queued }: { queued: boolean }) {
  const t = useT();
  return queued ? <Note tone="info">{t("savedOnPhone")}</Note> : null;
}

/** The three languages, each named in itself. */
export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <View style={s.langs}>
      {LANGS.map((l) => (
        <Pressable
          key={l.lang}
          accessibilityRole="button"
          accessibilityState={{ selected: l.lang === lang }}
          onPress={() => setLang(l.lang)}
          style={[s.lang, l.lang === lang && s.langOn]}
        >
          <Text style={l.lang === lang ? s.btnText : s.tx}>{l.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  body: { padding: 14, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: C.bd,
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  h: { fontSize: 18, fontWeight: "700", color: C.navy, textAlign: "left" },
  tx: { fontSize: 15, color: C.tx, textAlign: "left" },
  mut: { fontSize: 13, color: C.mut, textAlign: "left" },
  num: { writingDirection: "ltr", fontVariant: ["tabular-nums"] },
  btn: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: "center" },
  btnAcc: { backgroundColor: C.acc },
  btnBad: { backgroundColor: C.bad },
  btnGhost: { backgroundColor: C.card, borderWidth: 1, borderColor: C.bd },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  btnGhostText: { color: C.navy, fontWeight: "600", fontSize: 15 },
  field: { gap: 4 },
  input: {
    borderWidth: 1,
    borderColor: C.bd,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: C.tx,
    backgroundColor: "#fff",
    textAlign: "left",
  },
  note: { borderWidth: 1, borderRadius: 10, padding: 10, backgroundColor: "#fff" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" },
  pillText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  langs: { flexDirection: "row", gap: 6 },
  lang: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.bd,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#fff",
  },
  langOn: { backgroundColor: C.navy, borderColor: C.navy },
});
