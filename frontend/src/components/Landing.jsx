import { useI18n } from "../i18n.jsx";
import { BarsIcon, BulbIcon, CameraIcon, LangToggle, PlotArt, PrimaryButton, OutlineButton, SproutIcon } from "./ui.jsx";

// First screen for a new visitor, following the landing page of the design prototype (no stock photos).
export default function Landing({ onStart, onRegister }) {
  const { t } = useI18n();
  const steps = [
    { n: 1, Icon: SproutIcon }, { n: 2, Icon: CameraIcon }, { n: 3, Icon: BarsIcon }, { n: 4, Icon: BulbIcon },
  ];
  return (
    <div className="pb-8">
      <div className="overflow-hidden"><PlotArt className="h-44 w-full" /></div>
      <div className="px-5">
        <p className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-brand"><SproutIcon className="h-4 w-4" /> {t("welcome.kicker")}</p>
        <h1 className="mt-2 text-[34px] leading-[1.1] text-brand">{t("welcome.title")}</h1>
        <p className="mt-3 text-sm text-muted">{t("welcome.sub")}</p>
        <div className="mt-5 space-y-2.5">
          <PrimaryButton onClick={onStart}>{t("welcome.cta")}</PrimaryButton>
          <OutlineButton onClick={onRegister}>{t("welcome.register")}</OutlineButton>
        </div>

        <h2 className="display mt-8 text-xl">{t("welcome.how")}</h2>
        <ol className="mt-3 space-y-3">
          {steps.map(({ n, Icon }) => (
            <li key={n} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"><Icon className="h-5 w-5" /></span>
              <div>
                <p className="font-mono text-[10px] font-semibold text-outline">0{n}</p>
                <p className="font-semibold">{t(`welcome.s${n}.t`)}</p>
                <p className="text-xs text-muted">{t(`welcome.s${n}.b`)}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-5 rounded-xl bg-warn-bg px-3 py-2.5 text-xs font-medium text-warn-ink">{t("welcome.sim")}</p>
        <p className="mt-3 text-center text-[11px] text-muted">{t("welcome.guide")}</p>
        <div className="mt-4 flex justify-center"><LangToggle /></div>
      </div>
    </div>
  );
}
