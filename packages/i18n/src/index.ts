import { strings, type StringKey } from "./strings";
import { urdu } from "./urdu";

export { strings, urdu, type StringKey };

export type Lang = "ar" | "en" | "ur";

/** The languages the apps speak, each named in itself (Hamed, 10 Dec 2026: Arabic, English, Urdu). */
export const LANGS: { lang: Lang; label: string; rtl: boolean }[] = [
  { lang: "ar", label: "العربية", rtl: true },
  { lang: "en", label: "English", rtl: false },
  { lang: "ur", label: "اردو", rtl: true },
];

export const isLang = (value: string | null | undefined): value is Lang =>
  LANGS.some((l) => l.lang === value);

export const isRtl = (lang: Lang) => LANGS.find((l) => l.lang === lang)?.rtl ?? false;

/** Translate a key; unknown keys (such as a server refusal code) come back as they are. */
export function translate(lang: Lang, key: string): string {
  const pair = (strings as Record<string, readonly [string, string]>)[key];
  if (!pair) return key;
  if (lang === "ur") return urdu[key as StringKey];
  return pair[lang === "ar" ? 0 : 1];
}

/** The name of a catalog row: Arabic in Arabic; English in English and Urdu (rows have no Urdu name). */
export function nameIn(lang: Lang, row: { nameAr: string; nameEn: string } | undefined | null) {
  return row ? (lang === "ar" ? row.nameAr : row.nameEn) : "";
}

/** Numbers stay Western digits in every language, as on the prototype and the meters. */
export const fmtLitres = (n: number) => n.toLocaleString("en-US");
export const fmtSar = (halalas: number) =>
  (halalas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Dates in the reader's language, with Western digits and the Gregorian calendar. */
const LOCALE: Record<Lang, string> = {
  ar: "ar-SA-u-nu-latn-ca-gregory",
  en: "en-GB",
  ur: "ur-PK-u-nu-latn",
};
export const fmtTime = (at: Date, lang: Lang = "en") =>
  at.toLocaleString(LOCALE[lang], {
    timeZone: "Asia/Riyadh",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
