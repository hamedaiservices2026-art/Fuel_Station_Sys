import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { I18nManager } from "react-native";
import { reloadAppAsync } from "expo";
import { getLocales } from "expo-localization";
import { SQLiteStorage } from "expo-sqlite/kv-store";
import { fmtTime, isLang, isRtl, nameIn, translate, type Lang } from "@okten/i18n";

export { fmtLitres, fmtSar, LANGS, type Lang } from "@okten/i18n";

const prefs = new SQLiteStorage("okten-prefs");

/** The language kept on this phone, else the phone's own language (default 72), else Arabic. */
function startLang(): Lang {
  const saved = prefs.getItemSync("lang");
  if (isLang(saved)) return saved;
  const phone = getLocales()[0]?.languageCode ?? null;
  return isLang(phone) ? phone : "ar";
}

/** Lay the screens out right to left or not. React Native reads this only at start. */
function directionMatches(lang: Lang): boolean {
  return Boolean(I18nManager.isRTL) === isRtl(lang);
}

async function restartIn(lang: Lang) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(isRtl(lang));
  try {
    await reloadAppAsync("language direction changed");
  } catch {
    // Some test and development hosts cannot restart; the direction applies on the next start.
  }
}

const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({
  lang: "ar",
  setLang: () => undefined,
});

export function LangProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initial ?? startLang());
  useEffect(() => {
    if (!initial && !directionMatches(lang)) void restartIn(lang);
    // Only at start: a later change goes through setLang.
  }, []);
  const setLang = (next: Lang) => {
    prefs.setItemSync("lang", next);
    setLangState(next);
    if (!directionMatches(next)) void restartIn(next);
  };
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

/** Translate a key; unknown keys (such as a server refusal code) come back as they are. */
export function useT() {
  const { lang } = useLang();
  return (key: string) => translate(lang, key);
}

export function useName() {
  const { lang } = useLang();
  return (row: { nameAr: string; nameEn: string } | undefined | null) => nameIn(lang, row);
}

/** A date and time in the person's language (month names localised, digits stay Western). */
export function useFmtTime() {
  const { lang } = useLang();
  return (at: Date) => fmtTime(at, lang);
}
