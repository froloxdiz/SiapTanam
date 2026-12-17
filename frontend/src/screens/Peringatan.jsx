import { useI18n } from "../i18n.jsx";
import { useRecommendation } from "../lib/recommendation.js";
import Button from "../ui/Button.jsx";
import { ErrorState, Loading } from "../ui/Feedback.jsx";
import { BackHeader } from "../ui/Headers.jsx";
import Icon from "../ui/Icon.jsx";
import { RecommendationEmpty } from "./RekomendasiTanam.jsx";

const CATEGORY_ICON = { pupuk: "compost", air: "water_drop", lahan: "landscape" };

// Screen 13: warnings for fertilizer (pupuk), water (air) and land (lahan). Yellow when the status is "perhatian",
// mint with a check badge when it is "aman".
export default function Peringatan({ plotId, onBack, onHome, onStart }) {
  const { t, lang, errorText } = useI18n();
  const [state, reload] = useRecommendation(plotId);
  const { status, rec } = state;

  return (
    <div>
      <BackHeader title={t("wr.title")} subtitle={t("wr.subtitle")} onBack={onBack} backLabel={t("rec.backLabelWarn")} />
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24 pt-gutter-md">
        {status === "loading" && <Loading count={3} height="h-28" />}
        {status === "error" && <ErrorState message={errorText(state.error)} onRetry={() => reload()} />}
        {status === "empty" && <RecommendationEmpty onStart={onStart} />}
        {status === "ready" && (
          <>
            {rec.is_sample_data && <p className="font-body text-body-sm text-on-surface-variant text-pretty">{t("wr.banner")}</p>}
            {/* Desktop: the three categories side by side. */}
            <div className="grid grid-cols-1 gap-gutter-md lg:grid-cols-3">
            {rec.warnings.map((w) => {
              const safe = w.status === "aman";
              const ink = safe ? "text-on-secondary-container" : "text-on-warning-container";
              return (
                <article key={w.category} className={`flex flex-col gap-gutter-sm rounded-xl p-gutter-md ${safe ? "bg-secondary-container" : "bg-warning-container"}`}>
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm">
                      <Icon name={safe ? "verified" : CATEGORY_ICON[w.category] ?? "warning"} className={`text-[22px] ${ink}`} />
                      <h2 className={`font-sans text-headline-sm ${ink}`}>{t(`wr.${w.category}`)}</h2>
                    </div>
                    <span className={`rounded-full bg-surface-container-lowest px-3 py-0.5 font-label text-label-sm ${safe ? "text-primary" : "text-on-warning-container"}`}>{t(`wr.${w.status}`)}</span>
                  </div>
                  <p className={`font-body text-body-md text-pretty ${ink}`}>{w.text[lang]}</p>
                </article>
              );
            })}
            </div>
            <section className="rounded-xl border border-outline-variant bg-surface-container-low p-gutter-md">
              <p className="font-body text-body-sm text-on-surface-variant text-pretty">{t("wr.note")}</p>
            </section>
          </>
        )}
        <Button onClick={onHome} className="lg:w-auto lg:self-start lg:px-10">{t("wr.back")}</Button>
      </main>
    </div>
  );
}
