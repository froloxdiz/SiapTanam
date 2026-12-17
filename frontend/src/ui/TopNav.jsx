import { useI18n } from "../i18n.jsx";
import { TABS } from "./BottomNav.jsx";
import { buttonClass } from "./Button.jsx";
import Icon from "./Icon.jsx";
import LangToggle from "./LangToggle.jsx";

// Desktop top bar of the app (lg and up), styled like the landing page header. Phones use BottomNav instead.
export default function TopNav({ active, go, onHome, onRegister }) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-30 hidden border-b border-outline-variant bg-surface lg:block">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-gutter-lg px-gutter-lg py-gutter-md">
        <a href="#/welcome" onClick={(e) => { e.preventDefault(); onHome(); }} title={t("nav.home")} className="flex items-center gap-gutter-sm rounded-full">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary"><Icon name="eco" className="text-[20px]" /></span>
          <span className="whitespace-nowrap font-display text-headline-sm text-on-surface">{t("app.name")}</span>
          <span className="inline-flex items-center rounded-full bg-secondary-container px-3 py-0.5 font-label text-label-md text-on-secondary-container">{t("app.village")}</span>
        </a>
        <nav aria-label={t("nav.menu")} className="flex items-center gap-gutter-sm">
          {TABS.map((tab) => {
            const on = tab.id === active;
            return (
              <a
                key={tab.id}
                href={`#${tab.to}`}
                onClick={(e) => { e.preventDefault(); go(tab.to); }}
                aria-current={on ? "page" : undefined}
                className={`inline-flex items-center gap-gutter-xs rounded-full px-4 py-2 font-label text-label-lg transition-colors duration-[120ms] ${on ? "bg-secondary-container text-on-secondary-container" : "text-on-surface-variant hover:text-primary"}`}
              >
                <Icon name={tab.icon} filled={on} className="text-[20px]" />
                {t(tab.label)}
              </a>
            );
          })}
        </nav>
        <div className="flex items-center gap-gutter-sm">
          <LangToggle />
          <button type="button" onClick={onRegister} className={buttonClass({ size: "sm" })}>
            <Icon name="add" className="text-[20px]" />
            <span>{t("land.register")}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
