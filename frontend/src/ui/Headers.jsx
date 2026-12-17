import { useI18n } from "../i18n.jsx";
import Badge from "./Badge.jsx";
import Icon from "./Icon.jsx";
import LangToggle from "./LangToggle.jsx";

// Header of a top-level tab screen (Lahan Saya, Pilih lahan): kicker, big Fraunces title, count pill, language switch.
// With onHome, the leaf logo and a home button next to the language switch lead back to the landing page.
export function AppHeader({ kicker, title, count, brand = false, onHome }) {
  const { t } = useI18n();
  const logoClass = "inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary";
  return (
    <header className="flex items-center justify-between gap-gutter-sm px-gutter-md pb-gutter-md pt-gutter-lg lg:px-0 lg:pt-gutter-xl">
      <div className="flex min-w-0 items-center gap-gutter-sm">
        {brand && (onHome ? (
          <button type="button" onClick={onHome} aria-label={t("nav.home")} title={t("nav.home")} className={`${logoClass} transition-colors duration-[120ms] hover:bg-primary-container`}>
            <Icon name="eco" className="text-[20px]" />
          </button>
        ) : (
          <span className={logoClass}>
            <Icon name="eco" className="text-[20px]" />
          </span>
        ))}
        <div className="min-w-0">
          <p className="truncate font-label text-label-md text-primary">{kicker}</p>
          <h1 className="truncate font-display text-display-md-mobile text-on-surface lg:text-display-md">{title}</h1>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-gutter-sm">
        {/* On desktop the top bar has the home link and the language switch. */}
        <div className="flex items-center gap-gutter-sm lg:hidden">
          {onHome && <HeaderIconButton icon="home" label={t("nav.home")} title={t("nav.home")} onClick={onHome} />}
          <LangToggle />
        </div>
        {count != null && <Badge>{count}</Badge>}
      </div>
    </header>
  );
}

// Sticky header of an inner screen: round back button, Fraunces title, subtitle, optional slot on the right.
export function BackHeader({ title, subtitle, onBack, backLabel, right }) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-gutter-sm border-b border-outline-variant bg-surface px-gutter-md py-gutter-md lg:static lg:bg-transparent lg:px-0 lg:pb-gutter-lg lg:pt-gutter-xl">
      <div className="flex min-w-0 items-center gap-gutter-sm">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel ?? t("common.back")}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface transition-colors duration-[120ms] hover:bg-surface-variant"
          >
            <Icon name="arrow_back" className="text-[20px]" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="truncate font-display text-headline-sm text-on-surface lg:text-headline-md">{title}</h1>
          {subtitle && <p className="truncate font-body text-body-sm text-on-surface-variant">{subtitle}</p>}
        </div>
      </div>
      {right}
    </header>
  );
}

// The round icon button used in the header's right slot (for example refresh).
export function HeaderIconButton({ icon, label, spinning = false, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-primary transition-colors duration-[120ms] hover:bg-surface-variant disabled:opacity-60"
    >
      <Icon name={icon} className={`text-[20px] ${spinning ? "animate-spin" : ""}`} />
    </button>
  );
}
