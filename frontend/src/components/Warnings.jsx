import { useI18n } from "../i18n.jsx";
import { plotMeta } from "./plotMeta.js";
import { RecommendationEmpty, useRecommendation } from "./Recommendation.jsx";
import { Banner, ErrorBox, OutlineButton, ScreenHeader } from "./ui.jsx";

const STATUS_STYLE = { perhatian: "bg-warn-bg text-warn-ink", aman: "bg-ok-soft text-ok" };

// Screen 5b: warnings for fertilizer (pupuk), water (air) and land (lahan).
export default function Warnings({ plotId, onBack, onHome, onStart, onPlots }) {
  const { t, num, lang, errorText } = useI18n();
  const [state, reload] = useRecommendation(plotId);
  const { status, plot, rec } = state;

  return (
    <div className="pb-6">
      <ScreenHeader title={t("wr.title")} subtitle={status === "ready" ? t("wr.subtitle") : plotMeta(plot, num, t)} onBack={onBack} />
      <div className="space-y-3 px-4">
        {status === "loading" && <div aria-busy="true" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-white" />)}</div>}
        {status === "error" && <><ErrorBox>{errorText(state.error)}</ErrorBox><OutlineButton onClick={() => reload()}>{t("common.retry")}</OutlineButton></>}
        {status === "empty" && <RecommendationEmpty plot={plot} onStart={onStart} onPlots={onPlots} />}
        {status === "ready" && (
          <>
            {rec.is_sample_data && <Banner>{t("wr.banner")}</Banner>}
            {rec.warnings.map((w) => (
              <article key={w.category} className="rounded-2xl bg-white p-3 border border-line shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold">{t(`wr.${w.category}`)}</h2>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[w.status]}`}>{t(`wr.${w.status}`)}</span>
                </div>
                <p className="mt-1.5 text-xs">{w.text[lang]}</p>
              </article>
            ))}
            <p className="text-[11px] text-muted">{t("wr.note")}</p>
          </>
        )}
        <OutlineButton onClick={onHome}>{t("wr.back")}</OutlineButton>
      </div>
    </div>
  );
}
