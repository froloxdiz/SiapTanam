import { useI18n } from "../i18n.jsx";
import { cropHero } from "../lib/photos.js";
import { useRecommendation, weekOfMonth } from "../lib/recommendation.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { Card } from "../ui/Card.jsx";
import { Banner, EmptyState, ErrorBox, ErrorState, Loading } from "../ui/Feedback.jsx";
import { TwoCol } from "../ui/Layout.jsx";
import { BackHeader } from "../ui/Headers.jsx";
import Icon from "../ui/Icon.jsx";

const RISK_TONE = { rendah: "secondary", sedang: "warning", tinggi: "error" };

// Shown by screens 12 and 13 when the plot has no crop suitability yet.
export function RecommendationEmpty({ onStart }) {
  const { t } = useI18n();
  return (
    <EmptyState icon="lightbulb" title={t("rec.empty")} body={t("rec.emptyBody")}>
      <Button onClick={onStart}>{t("cm.toAnalysis")}</Button>
    </EmptyState>
  );
}

// Screen 12: Rekomendasi tanam.
export default function RekomendasiTanam({ plotId, onBack, onNext, onStart }) {
  const { t, num, lang, locale, errorText } = useI18n();
  const [state, reload] = useRecommendation(plotId);
  const { status, plot, rec } = state;
  const subtitle = plot && (plot.area_m2 != null ? t("cm.subtitle", { name: plot.name, area: `${num(plot.area_m2)} m²` }) : plot.name);
  const header = <BackHeader title={t("rec.title")} subtitle={subtitle} onBack={onBack} backLabel={t("rec.backLabel")} />;

  if (status === "loading") return <div>{header}<main className="px-gutter-md lg:px-0 py-gutter-md"><Loading count={3} height="h-32" caption={t("rec.working")} /></main></div>;
  if (status === "error") return <div>{header}<main className="px-gutter-md lg:px-0 py-gutter-md"><ErrorState message={errorText(state.error)} onRetry={() => reload()} /></main></div>;
  if (status === "empty") return <div>{header}<main className="px-gutter-md lg:px-0 py-gutter-md"><RecommendationEmpty onStart={onStart} /></main></div>;

  const crop = t(`crop.${rec.top_crop_key}`);
  const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const e = rec.estimates;
  const needs = [
    { k: "water", label: t("est.water"), tier: e.water.tier, note: e.water.note[lang], accent: true },
    { k: "fert", label: t("est.fert"), tier: e.fertilizer.tier, note: e.fertilizer.note[lang] },
    { k: "seed", label: t("est.seed"), tier: e.seed.tier, note: e.seed.note[lang], qty: e.seed.quantity != null ? t("rec.seedQty", { q: num(e.seed.quantity), unit: e.seed.unit_label[lang] }) : null },
  ];

  return (
    <div>
      {header}
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24 pt-gutter-md">
        {rec.is_sample_data && <Banner>{t("rec.banner")}</Banner>}

        <TwoCol
          left={<>
            <article className="overflow-hidden rounded-xl bg-primary text-on-primary shadow-sm">
              <img src={cropHero(rec.top_crop_key)} alt={t("rec.heroAlt")} className="h-40 w-full object-cover lg:h-64" />
              <div className="flex flex-col gap-gutter-xs p-gutter-md">
                <span className="font-label text-label-md text-on-primary-container">{t("rec.for")}</span>
                <h2 className="font-display text-display-md-mobile text-on-primary">{crop}</h2>
                <p className="font-body text-body-md text-on-primary-container">{t(`rec.top.${rec.top_tier}`)}</p>
                <p className="font-mono text-mono-sm text-on-primary-container tabular-nums">{t("cm.score", { n: rec.top_score })}</p>
              </div>
            </article>

            <Card className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface-variant">{t("rec.window")}</span>
                <Badge size="sm" tone={RISK_TONE[rec.risk_level]}>{t(`risk.${rec.risk_level}`)}</Badge>
              </div>
              <p className="font-sans text-headline-sm text-on-surface">{t("rec.weekOf", weekOfMonth(rec.planting_start, locale))}</p>
              <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{t("rec.range", { from: day(rec.planting_start), to: day(rec.planting_end) })}</p>
              <p className="font-body text-body-sm text-on-surface-variant text-pretty">{rec.window_note[lang]}</p>
              <div className="mt-gutter-xs flex flex-col gap-gutter-xs border-t border-outline-variant pt-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-variant">{t("rec.rain")} · {t("rec.rainHint")}</span>
                <div className="grid grid-cols-3 gap-gutter-sm" role="group" aria-label={t("rec.rain")}>
                  {["kering", "cukup", "lebat"].map((r) => (
                    <button key={r} type="button" disabled={state.busy} aria-pressed={rec.rainfall_flag === r} onClick={() => rec.rainfall_flag !== r && reload(r)}
                      className={`rounded-full py-2 font-label text-label-md transition-colors duration-[120ms] disabled:opacity-60 ${rec.rainfall_flag === r ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface hover:bg-surface-container"}`}>
                      {t(`rain.${r}`)}
                    </button>
                  ))}
                </div>
              </div>
              {state.error && <ErrorBox>{errorText(state.error)}</ErrorBox>}
            </Card>
          </>}
          right={<>
            <section className="flex flex-col gap-gutter-sm">
              <h2 className="font-sans text-headline-sm text-on-surface">{t("rec.needs")}</h2>
              <div className="grid grid-cols-3 gap-gutter-sm lg:grid-cols-1">
                {needs.map((c) => (
                  <div key={c.k} className="flex flex-col gap-1 rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-sm">
                    <span className="font-label text-label-sm text-on-surface-variant">{c.label}</span>
                    <p className={`font-label text-label-lg ${c.accent ? "text-primary" : "text-on-surface"}`}>{t(`est.tier.${c.tier}`)}</p>
                    <p className="font-body text-body-sm text-on-surface-variant">{c.note}</p>
                    {c.qty && <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{c.qty}</p>}
                  </div>
                ))}
              </div>
              {e.planting_note && <p className="font-body text-body-sm text-on-surface-variant"><b className="font-semibold text-on-surface">{t("rec.plantNote")}:</b> {e.planting_note[lang]}</p>}
            </section>

            <Card className="flex flex-col gap-gutter-sm">
              <h2 className="font-sans text-headline-sm text-on-surface">{t("rec.why", { crop: crop.toLowerCase() })}</h2>
              <ul className="flex flex-col gap-gutter-xs">
                {rec.reasons.map((r) => (
                  <li key={r.code} className="flex items-start gap-gutter-sm">
                    <Icon name="check" className="mt-0.5 text-[18px] text-primary" />
                    <span className="font-body text-body-sm text-on-surface-variant">{r.text[lang]}</span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-outline-variant pt-gutter-xs font-body text-body-sm text-on-surface-variant">{t("rec.disclaimer")}</p>
            </Card>

            <Button onClick={onNext}>{t("rec.next")}</Button>
          </>}
        />
      </main>
    </div>
  );
}
