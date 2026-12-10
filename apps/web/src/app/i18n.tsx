import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { isLang, isRtl, LANGS, nameIn, translate, type Lang } from "@okten/i18n";

import { fmtTime as fmtTimeIn } from "@okten/i18n";

export { fmtLitres, fmtSar, LANGS, type Lang, type StringKey } from "@okten/i18n";

/** Dates in the page's language (set before each re-render, see LangProvider). */
export const fmtTime = (at: Date) =>
  fmtTimeIn(at, isLang(document.documentElement.lang) ? document.documentElement.lang : "en");

const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({
  lang: "ar",
  setLang: () => undefined,
});

function remembered(): string | null {
  try {
    return localStorage.getItem("okten.lang");
  } catch {
    return null;
  }
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = remembered();
    const first = isLang(saved) ? saved : "ar";
    document.documentElement.lang = first;
    return first;
  });
  // The page's lang is set before the re-render, so dates formatted during it follow the choice.
  const setLang = (next: Lang) => {
    document.documentElement.lang = next;
    setLangState(next);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? "rtl" : "ltr";
    try {
      localStorage.setItem("okten.lang", lang);
    } catch {
      // Storage can be blocked (private mode, sandboxed frames); the language just isn't remembered.
    }
  }, [lang]);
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

/** The name of a catalog row: Arabic in Arabic; English in English and Urdu (rows have no Urdu name). */
export function useName() {
  const { lang } = useLang();
  return (row: { nameAr: string; nameEn: string } | undefined | null) => nameIn(lang, row);
}

/** The language picker shown on every screen. */
export function LangSwitch() {
  const { lang, setLang } = useLang();
  const t = useT();
  return (
    <select
      className="lang"
      aria-label={t("language")}
      value={lang}
      onChange={(e) => setLang(e.target.value as Lang)}
    >
      {LANGS.map((l) => (
        <option key={l.lang} value={l.lang}>
          {l.label}
        </option>
      ))}
    </select>
  );
}
