import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Outcome } from "@okten/gateway";
import { LANGS, useLang, useT } from "../lib/i18n";
import { SignBand } from "./brand";
import { C, faceOf, LIFT, R, type Weight } from "./theme";

export { C } from "./theme";

/** Text in the person's language's face; `latin` keeps figures in Lexend Deca. */
export function Txt({
  children,
  weight = 400,
  kind = "body",
  style,
  numberOfLines,
}: {
  children: ReactNode;
  weight?: Weight;
  kind?: "body" | "head" | "latin";
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const { lang } = useLang();
  // Urdu Naskh needs more room between lines (web: line-height 1.75).
  const flat =
    lang === "ur" && kind !== "latin" ? (StyleSheet.flatten([s.tx, style]) as TextStyle) : null;
  const urdu =
    flat && flat.lineHeight === undefined ? { lineHeight: (flat.fontSize ?? 16) * 1.75 } : null;
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[s.tx, style, urdu, { fontFamily: faceOf(lang, weight, kind) }]}
    >
      {children}
    </Text>
  );
}

/**
 * A screen: the shell's header, the scrolling body on the ground colour, and an optional footer
 * (the bottom tabs). With `scroll={false}` the child lays out its own body, for a sticky bar.
 */
export function Screen({
  children,
  header,
  footer,
  scroll = true,
}: {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
}) {
  return (
    <SafeAreaView style={s.screen} edges={["left", "right"]}>
      {header}
      {scroll ? <Body>{children}</Body> : <View style={{ flex: 1 }}>{children}</View>}
      {footer}
    </SafeAreaView>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** A white plate on the ground, with the web's lift. */
export function Card({
  children,
  testID,
  tone,
}: {
  children: ReactNode;
  testID?: string;
  tone?: "done" | "low" | undefined;
}) {
  return (
    <View
      style={[s.card, tone === "done" && s.cardDone, tone === "low" && { borderColor: C.warnLine }]}
      testID={testID}
    >
      {children}
    </View>
  );
}

/** An indigo sign band and the plates under it. */
export function Section({
  title,
  right,
  children,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      <SignBand title={title} right={right} />
      {children}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={s.row}>{children}</View>;
}

/** A card's heading: indigo, in the heading face. */
export function H({ children }: { children: ReactNode }) {
  return (
    <Txt weight={700} kind="head" style={s.h}>
      {children}
    </Txt>
  );
}

export function T({
  children,
  muted,
  bold,
}: {
  children: ReactNode;
  muted?: boolean;
  bold?: boolean;
}) {
  return (
    <Txt weight={bold ? 700 : 400} style={muted ? s.mut : undefined}>
      {children}
    </Txt>
  );
}

/** Numbers stay Western digits, left to right and tabular in every language. */
export function Num({
  children,
  big,
  bad,
}: {
  children: ReactNode;
  big?: boolean;
  bad?: boolean | undefined;
}) {
  return (
    <Txt
      weight={600}
      kind="latin"
      style={[
        s.num,
        big && { fontSize: 16 },
        bad && { color: C.bad, fontFamily: faceOf("en", 700) },
      ]}
    >
      {children}
    </Txt>
  );
}

/** Key figures in a well: label over value, two to a row (the web's .kv). */
export function Figures({
  items,
}: {
  items: { label: string; value: ReactNode; bad?: boolean | undefined; latin?: boolean }[];
}) {
  return (
    <View style={s.kv}>
      {items.map((f) => (
        <View key={f.label} style={s.kvItem}>
          <Txt style={s.kvLabel}>{f.label}</Txt>
          {f.latin === false ? (
            <Txt weight={700} style={{ fontSize: 16 }}>
              {f.value}
            </Txt>
          ) : (
            <Num big bad={f.bad}>
              {f.value}
            </Num>
          )}
        </View>
      ))}
    </View>
  );
}

type Tone = "primary" | "go" | "ghost" | "danger" | "bad";

const BUTTON: Record<Tone, { bg: string; fg: string; ring?: string }> = {
  primary: { bg: C.indigo, fg: "#fff" },
  go: { bg: C.teal, fg: C.indigo },
  ghost: { bg: C.card, fg: C.indigo, ring: C.line2 },
  danger: { bg: C.card, fg: C.bad, ring: C.badRing },
  bad: { bg: C.bad, fg: "#fff" },
};

/**
 * The web's buttons: indigo primary, teal go (the step that moves the work on), white ghost and
 * red-ringed danger. 52px tall on the phone, the driver's size.
 */
export function Button({
  label,
  onPress,
  tone = "go",
  disabled,
  icon,
  small,
  flex,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
  disabled?: boolean;
  icon?: ReactNode;
  small?: boolean;
  flex?: boolean;
}) {
  const look = BUTTON[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSm,
        flex && { flex: 1 },
        { backgroundColor: look.bg },
        look.ring && { borderWidth: 1.5, borderColor: look.ring },
        disabled && { backgroundColor: C.disabledBg, borderWidth: 0 },
        pressed && !disabled && { opacity: 0.85, transform: [{ translateY: 1 }] },
      ]}
    >
      {icon}
      <Txt
        weight={600}
        style={[
          s.btnText,
          small && { fontSize: 14 },
          { color: disabled ? C.disabledInk : look.fg },
        ]}
      >
        {label}
      </Txt>
    </Pressable>
  );
}

/** A labelled input, 52px with 19px figures when it takes a number. */
export function Field({ label, ...input }: { label: string } & TextInputProps) {
  const { lang } = useLang();
  const [focus, setFocus] = useState(false);
  const numeric = input.keyboardType === "number-pad" || input.keyboardType === "decimal-pad";
  return (
    <View style={s.field}>
      <Txt weight={600} style={s.label}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={C.disabledInk}
        selectionColor={C.tealInk}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[
          s.input,
          numeric && s.inputNum,
          { fontFamily: numeric ? faceOf("en", 600, "latin") : faceOf(lang, 400) },
          focus && { borderColor: C.tealInk },
        ]}
        {...input}
      />
    </View>
  );
}

/**
 * The web's minus/plus stepper for a small count, big enough to use with gloves: 56px buttons
 * either side of a centred tabular figure.
 */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 99,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  const t = useT();
  const step = (by: number) => onChange(Math.max(min, Math.min(max, value + by)));
  const button = (by: number, name: string, glyph: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={() => step(by)}
      style={({ pressed }) => [
        s.stepBtn,
        pressed && { backgroundColor: C.tealSoft, borderColor: C.tealInk },
      ]}
    >
      <Text style={{ fontFamily: faceOf("en", 600, "latin"), fontSize: 24, color: C.indigo }}>
        {glyph}
      </Text>
    </Pressable>
  );
  return (
    <View style={s.field}>
      <Txt weight={600} style={s.label}>
        {label}
      </Txt>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {button(-1, t("loadLess"), "−")}
        <TextInput
          accessibilityLabel={label}
          keyboardType="number-pad"
          selectionColor={C.tealInk}
          value={String(value)}
          onChangeText={(v) => {
            const n = Number(v.replace(/\D/g, ""));
            onChange(Math.max(min, Math.min(max, n)));
          }}
          style={[
            s.input,
            s.inputNum,
            { flex: 1, textAlign: "center", minWidth: 0, fontFamily: faceOf("en", 600, "latin") },
          ]}
        />
        {button(1, t("loadMore"), "+")}
      </View>
    </View>
  );
}

const NOTE = {
  info: { bg: C.infoSoft, line: C.infoLine, ink: C.indigo },
  bad: { bg: C.badSoft, line: C.badLine, ink: C.badInk },
  ok: { bg: C.tealSoft, line: C.okLine, ink: C.okInk },
  warn: { bg: C.warnSoft, line: C.warnLine, ink: C.warnInk },
};

export function Note({ tone, children }: { tone: keyof typeof NOTE; children: ReactNode }) {
  const look = NOTE[tone];
  return (
    <View
      accessibilityRole={tone === "bad" ? "alert" : "text"}
      style={[s.note, { backgroundColor: look.bg, borderColor: look.line }]}
    >
      <Txt style={{ color: look.ink, fontSize: 14 }}>{children}</Txt>
    </View>
  );
}

const PILL = {
  info: { bg: C.infoSoft, ink: C.indigo2 },
  ok: { bg: C.tealSoft, ink: C.tealInk },
  bad: { bg: C.badSoft, ink: C.bad },
  warn: { bg: C.warnSoft, ink: C.warn },
  plain: { bg: C.infoSoft, ink: C.indigo },
};

export function Pill({ tone, label }: { tone: keyof typeof PILL; label: string }) {
  const look = PILL[tone];
  return (
    <View style={[s.pill, { backgroundColor: look.bg }]}>
      <Txt weight={600} style={[s.pillText, { color: look.ink }]}>
        {label}
      </Txt>
    </View>
  );
}

const STATUS_TONE: Record<string, keyof typeof PILL> = {
  new: "info",
  taken: "info",
  approved: "info",
  assigned: "warn",
  accepted: "warn",
  in_transit: "warn",
  delivered: "warn",
  waiting: "warn",
  completed: "ok",
  variance: "bad",
  rejected: "bad",
  not_delivered: "bad",
  cancelled: "plain",
};

export function StatusPill({ status }: { status: string }) {
  const t = useT();
  return <Pill tone={STATUS_TONE[status] ?? "plain"} label={t(status)} />;
}

export function Loading() {
  return <ActivityIndicator color={C.indigo} style={{ margin: 24 }} />;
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

/** The three languages, each named in itself; `onIndigo` for the account panel. */
export function LangSwitch({ onIndigo }: { onIndigo?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <View style={s.langs}>
      {LANGS.map((l) => {
        const on = l.lang === lang;
        return (
          <Pressable
            key={l.lang}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => setLang(l.lang)}
            style={[
              s.lang,
              onIndigo && { backgroundColor: "transparent", borderColor: C.indigo3 },
              on && {
                backgroundColor: onIndigo ? C.teal : C.indigo,
                borderColor: onIndigo ? C.teal : C.indigo,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: faceOf(l.lang, 600),
                fontSize: 14,
                color: on ? (onIndigo ? C.indigo : "#fff") : onIndigo ? "#fff" : C.indigo,
              }}
            >
              {l.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  body: { padding: 12, gap: 14, paddingBottom: 32 },
  card: {
    backgroundColor: C.card,
    borderRadius: R.phone,
    padding: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: C.line,
    boxShadow: LIFT,
  },
  cardDone: { borderColor: C.okLine, backgroundColor: "#fbfefd" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  h: { fontSize: 16.5, color: C.indigo },
  tx: { fontSize: 16, color: C.ink, textAlign: "left" },
  mut: { color: C.mut, fontSize: 14 },
  num: { writingDirection: "ltr", fontVariant: ["tabular-nums"], color: C.ink },
  kv: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 10,
    backgroundColor: C.well,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: R.sm,
    padding: 12,
  },
  kvItem: { width: "50%", paddingEnd: 8, gap: 2 },
  kvLabel: { fontSize: 13, color: C.mut },
  btn: {
    minHeight: 52,
    borderRadius: R.sm,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSm: { minHeight: 40, paddingHorizontal: 13, paddingVertical: 6 },
  btnText: { fontSize: 16, textAlign: "center" },
  field: { gap: 5 },
  label: { fontSize: 13, color: C.mut },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: C.line2,
    borderRadius: R.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    color: C.ink,
    backgroundColor: "#fff",
    textAlign: "left",
  },
  stepBtn: {
    width: 56,
    minHeight: 52,
    borderRadius: R.sm,
    borderWidth: 1.5,
    borderColor: C.line2,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
  },
  inputNum: { minHeight: 52, fontSize: 19, writingDirection: "ltr" },
  note: { borderWidth: 1, borderRadius: R.sm, paddingHorizontal: 14, paddingVertical: 11 },
  pill: {
    borderRadius: R.plate,
    paddingHorizontal: 9,
    paddingVertical: 3,
    alignSelf: "flex-start",
  },
  pillText: { fontSize: 12.5 },
  langs: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  lang: {
    borderRadius: R.sm,
    borderWidth: 1.5,
    borderColor: C.line2,
    paddingHorizontal: 12,
    minHeight: 38,
    justifyContent: "center",
    backgroundColor: "#fff",
  },
});
