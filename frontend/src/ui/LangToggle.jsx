import { useI18n } from "../i18n.jsx";

// ID / EN switch. The choice is remembered by I18nProvider.
export default function LangToggle({ className = "" }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t("lang.label")} className={`inline-flex overflow-hidden rounded-full border border-outline-variant bg-surface-container-lowest font-label text-label-sm ${className}`}>
      {["id", "en"].map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`px-2.5 py-1 transition-colors duration-[120ms] ${lang === l ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
