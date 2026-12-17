import { dictionaries } from "./dictionaries.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export const MAX_PHOTO_MB = 5;
const LOCALES = { id: "id-ID", en: "en-US" };
const I18nContext = createContext(null);

function initialLang() {
  try {
    const saved = localStorage.getItem("siap.lang");
    if (saved === "id" || saved === "en") return saved;
  } catch { /* storage unavailable */ }
  return "id";
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  const setLang = useCallback((l) => {
    setLangState(l);
    try { localStorage.setItem("siap.lang", l); } catch { /* ignore */ }
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const value = useMemo(() => {
    const locale = LOCALES[lang];
    const t = (key, vars = {}) => {
      const text = dictionaries[lang][key] ?? dictionaries.id[key] ?? key;
      return text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : `{${k}}`));
    };
    const has = (key) => key in dictionaries[lang];
    const num = (v, digits = 0) => Number(v).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    const tz = { timeZone: "Asia/Jakarta" };
    const dateLong = (iso) => new Date(iso).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short", year: "numeric", ...tz });
    const dateShort = (iso) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", ...tz });
    const timeOnly = (iso) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false, ...tz });
    const stamp = (iso) => new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, ...tz });
    const ago = (iso, now) => {
      const s = Math.max(0, Math.round((now - new Date(iso)) / 1000));
      if (s < 60) return t("ago.now");
      if (s < 3600) return t("ago.min", { n: Math.floor(s / 60) });
      if (s < 86400) return t("ago.hour", { n: Math.floor(s / 3600) });
      return t("ago.day", { n: Math.floor(s / 86400) });
    };
    // Turns an ApiError (or any Error) into text in the current language.
    const errorText = (err) => {
      if (!err) return "";
      const key = err.status === 0 ? "err.network" : err.code ? `err.${err.code}` : null;
      if (key && has(key)) return t(key, { mb: MAX_PHOTO_MB, status: err.status });
      if (err.status >= 500) return t("err.server", { status: err.status });
      return err.message;
    };
    return { lang, setLang, t, has, num, dateLong, dateShort, timeOnly, stamp, ago, errorText, locale };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
