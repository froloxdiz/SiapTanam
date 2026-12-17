import { useI18n } from "../i18n.jsx";
import Icon from "./Icon.jsx";

export const TABS = [
  { id: "plots", icon: "eco", label: "nav.plots", to: "/" },
  { id: "data", icon: "monitoring", label: "nav.data", to: "/data" },
  { id: "advice", icon: "lightbulb", label: "nav.advice", to: "/advice" },
];

// The shared bottom menu of the Stitch design: Lahan, Data lahan, Saran. The active tab has a filled icon.
export default function BottomNav({ active, go }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("nav.menu")} className="fixed inset-x-0 bottom-0 z-30 border-t lg:hidden border-outline-variant bg-surface-container-lowest">
      <div className="mx-auto grid h-16 max-w-md grid-cols-3">
        {TABS.map((tab) => {
          const on = tab.id === active;
          return (
            <a
              key={tab.id}
              href={`#${tab.to}`}
              onClick={(e) => { e.preventDefault(); go(tab.to); }}
              aria-current={on ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors duration-[120ms] ${on ? "text-primary" : "text-on-surface-variant hover:text-primary"}`}
            >
              <Icon name={tab.icon} filled={on} className="text-[22px]" />
              <span className="font-label text-label-sm">{t(tab.label)}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
