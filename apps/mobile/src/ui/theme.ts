import type { Lang } from "@okten/i18n";

/**
 * Okten's highway-sign colours, the same tokens as the web app (apps/web/DESIGN.md): indigo
 * plates with a white keyline, teal for go and current, a white working ground.
 */
export const C = {
  indigo: "#2e2156",
  indigo2: "#3a2c69",
  indigo3: "#4b3c82",
  onIndigoMut: "#c8c2e3",
  teal: "#45c2b1",
  teal2: "#63d0c1",
  tealInk: "#0d7466",
  tealSoft: "#e2f5f2",
  bg: "#f2f1f7",
  card: "#ffffff",
  well: "#f7f6fb",
  ink: "#1d1838",
  mut: "#5b5775",
  line: "#dddae8",
  line2: "#c9c5da",
  bad: "#b8321f",
  badSoft: "#fcebe8",
  badLine: "#efbdb4",
  badRing: "#e3a69c",
  badInk: "#7d1c0f",
  warn: "#8f5200",
  warnSoft: "#fff0d2",
  warnLine: "#f0c46b",
  warnInk: "#5c3500",
  gaugeAmber: "#e7a325",
  gaugeTrack: "#e6e3ef",
  infoSoft: "#ecebf5",
  infoLine: "#cfcae6",
  okLine: "#a9e0d7",
  okInk: "#075247",
  disabledBg: "#e4e2ec",
  disabledInk: "#8e8aa6",
} as const;

/** Corner radii: plate, small control, sign band, card, phone card. */
export const R = { plate: 6, sm: 8, sign: 10, r: 12, phone: 14 } as const;

/** The web's lift shadow; Android 9 and later draw it, older phones keep the border. */
export const LIFT = "0 1px 2px rgba(29, 24, 56, 0.06), 0 4px 14px -6px rgba(29, 24, 56, 0.12)";

/** The faces the app loads at start (see app/_layout.tsx), named by weight. */
export const FONTS = {
  latin: {
    400: "LexendDeca_400Regular",
    600: "LexendDeca_600SemiBold",
    700: "LexendDeca_700Bold",
  },
  arabic: {
    400: "NotoSansArabic_400Regular",
    600: "NotoSansArabic_600SemiBold",
    700: "NotoSansArabic_700Bold",
  },
  kufi: "NotoKufiArabic_700Bold",
} as const;

export type Weight = 400 | 600 | 700;

/**
 * The face for a piece of text: Lexend Deca for English and every number, Noto Kufi Arabic for
 * Arabic headings, Noto Sans Arabic for Arabic body text and all Urdu (Urdu readers expect Naskh).
 */
export function faceOf(lang: Lang, weight: Weight, kind: "body" | "head" | "latin" = "body") {
  if (kind === "latin" || lang === "en") return FONTS.latin[weight];
  if (kind === "head" && lang === "ar") return FONTS.kufi;
  return FONTS.arabic[weight];
}
