import { useI18n } from "../i18n.jsx";

const icon = (d, extra = {}) => function Icon({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...extra}>
      {d}
    </svg>
  );
};

export const SproutIcon = icon(<><path d="M12 21v-8" /><path d="M12 13c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6Z" /><path d="M12 11c0-3 2-5.5 6-5.5 0 3.2-2 5.5-6 5.5Z" /></>);
export const CameraIcon = icon(<><path d="M4 8h3l1.5-2h7L17 8h3v11H4Z" /><circle cx="12" cy="13" r="3.5" /></>);
export const BarsIcon = icon(<><path d="M6 20v-7" /><path d="M12 20V5" /><path d="M18 20v-10" /></>);
export const BulbIcon = icon(<><path d="M9 18h6" /><path d="M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" /></>);
export const ChevronLeft = icon(<path d="m15 5-7 7 7 7" />);
export const RefreshIcon = icon(<><path d="M20 11a8 8 0 0 0-14.5-3.5L4 9" /><path d="M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.5 3.5L20 15" /><path d="M20 20v-5h-5" /></>);
export const PinIcon = icon(<><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></>);
export const CheckIcon = icon(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const InfoIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></>);
export const DropIcon = icon(<path d="M12 3s6 6.2 6 10.5A6 6 0 0 1 6 13.5C6 9.2 12 3 12 3Z" />);
export const ThermoIcon = icon(<><path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z" /></>);
export const FlaskIcon = icon(<><path d="M9 3h6" /><path d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" /></>);
export const CloudRainIcon = icon(<><path d="M7 15a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1A3.5 3.5 0 0 1 17 15" /><path d="M9 18l-1 3" /><path d="M13 18l-1 3" /><path d="M17 18l-1 3" /></>);
export const SunIcon = icon(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" /></>);
export const WindIcon = icon(<><path d="M3 9h11a3 3 0 1 0-3-3" /><path d="M3 15h14a3 3 0 1 1-3 3" /></>);
export const BoltIcon = icon(<path d="M13 3 5 13h6l-1 8 8-10h-6Z" />);

export function LangToggle() {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t("lang.label")} className="inline-flex overflow-hidden rounded-full border border-line bg-white text-xs font-semibold">
      {["id", "en"].map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`px-2.5 py-1 ${lang === l ? "bg-brand text-white" : "text-muted"}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function ScreenHeader({ title, subtitle, onBack, chip }) {
  const { t } = useI18n();
  return (
    <header className="flex items-start gap-3 px-4 pb-3 pt-14">
      {onBack && (
        <button type="button" onClick={onBack} aria-label={t("common.back")} className="mt-0.5 shrink-0 rounded-full border border-line bg-white p-1.5 text-ink shadow-sm">
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      <div className="min-w-0 flex-1 pr-24">
        <h1 className="truncate text-[26px] leading-tight">{title}</h1>
        {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        {chip && <div className="mt-1.5">{chip}</div>}
      </div>
    </header>
  );
}

export function Chip({ tone = "grey", children, className = "" }) {
  const tones = {
    grey: "bg-surface text-muted", mint: "bg-brand-soft text-brand", ok: "bg-ok-soft text-ok",
    warn: "bg-warn-bg text-warn-ink", danger: "bg-danger-soft text-danger",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tones[tone]} ${className}`}>{children}</span>;
}

// A picture stand-in for a plot with no photo: plain terrain drawn in SVG, no stock photo.
export function PlotArt({ className = "" }) {
  return (
    <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <rect width="320" height="120" fill="#d9ece8" />
      <circle cx="262" cy="30" r="14" fill="#f4d58d" />
      <path d="M0 78 Q70 40 150 70 T320 56 V120 H0Z" fill="#9cc7be" />
      <path d="M0 96 Q90 62 180 90 T320 80 V120 H0Z" fill="#0e766f" />
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M-20 ${108 - i * 3} Q150 ${84 - i * 3} 340 ${104 - i * 3}`} stroke="#015c55" strokeOpacity=".45" strokeWidth="2" fill="none" />)}
    </svg>
  );
}

export function PrimaryButton({ children, className = "", ...rest }) {
  return (
    <button type="button" {...rest} className={`flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 ${className}`}>
      {children}
    </button>
  );
}

export function OutlineButton({ children, className = "", ...rest }) {
  return (
    <button type="button" {...rest} className={`flex w-full items-center justify-center gap-2 rounded-xl border border-brand bg-white px-4 py-3.5 text-sm font-semibold text-brand disabled:opacity-60 ${className}`}>
      {children}
    </button>
  );
}

export function ErrorBox({ children }) {
  return <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{children}</p>;
}

export function Banner({ children }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-warn-bg px-3 py-2.5 text-xs font-medium text-warn-ink">
      <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

export function ProgressBar({ percent }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-brand-soft" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-brand transition-all" style={{ width: `${percent}%` }} />
    </div>
  );
}
