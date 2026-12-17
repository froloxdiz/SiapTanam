import { useEffect, useState } from "react";
import { createRecommendation, getLatestRecommendation, getLatestSuitability, getPlot } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { plotMeta, shared } from "./plotMeta.js";
import { Banner, CheckIcon, ErrorBox, OutlineButton, PrimaryButton, ScreenHeader } from "./ui.jsx";

const RISK_STYLE = { rendah: "bg-ok-soft text-ok", sedang: "bg-warn-bg text-warn-ink", tinggi: "bg-danger-soft text-danger" };

// Loads the newest recommendation of a plot, building a new one when the crop suitability changed since the last one.
// Shared by screens 5a and 5b.
export function useRecommendation(plotId) {
  const [state, setState] = useState({ status: "loading" }); // loading | empty | ready | error

  const load = (rainfall) => {
    setState((s) => (rainfall && s.status === "ready" ? { ...s, busy: true, error: null } : { status: "loading" }));
    shared(`5-${plotId}-${rainfall ?? ""}`, async () => {
      try {
        const plot = await getPlot(plotId);
        const run = await getLatestSuitability(plotId).catch((e) => (e.code === "suitability_not_found" ? null : Promise.reject(e)));
        if (!run) return { status: "empty", plot };
        let rec = await getLatestRecommendation(plotId).catch((e) => (e.code === "recommendation_not_found" ? null : Promise.reject(e)));
        if (rainfall || !rec || rec.suitability_run_id !== run.id) rec = await createRecommendation(plotId, rainfall ? { rainfall } : {});
        return { status: "ready", plot, rec };
      } catch (error) {
        return { error };
      }
    }).then((next) => setState((s) => (next.error ? (s.status === "ready" ? { ...s, busy: false, error: next.error } : { status: "error", error: next.error }) : next)));
  };
  useEffect(() => { load(); }, [plotId]); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, load];
}

export function weekOfMonth(iso, locale) {
  const d = new Date(`${iso}T00:00:00`);
  return { n: Math.floor((d.getDate() - 1) / 7) + 1, month: d.toLocaleDateString(locale, { month: "long" }) };
}

export function RecommendationEmpty({ plot, onStart, onPlots }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2 rounded-2xl border border-dashed border-line bg-white p-5 text-center">
      <p className="font-bold">{t("rec.empty")}</p>
      <p className="text-sm text-muted">{plot ? t("rec.emptyBody") : t("rec.noPlot")}</p>
      {plot ? <PrimaryButton onClick={onStart}>{t("cm.toAnalysis")}</PrimaryButton> : <PrimaryButton onClick={onPlots}>{t("rec.toPlots")}</PrimaryButton>}
    </div>
  );
}

// Screen 5a: planting recommendation.
export default function Recommendation({ plotId, onBack, onNext, onStart, onPlots }) {
  const { t, num, lang, locale, errorText } = useI18n();
  const [state, reload] = useRecommendation(plotId);
  const { status, plot, rec } = state;

  if (status === "loading") {
    return (
      <div aria-busy="true">
        <ScreenHeader title={t("rec.title")} onBack={onBack} />
        <div className="space-y-3 px-4"><div className="h-28 animate-pulse rounded-2xl bg-white" /><p className="text-center text-xs text-muted">{t("rec.working")}</p></div>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div>
        <ScreenHeader title={t("rec.title")} onBack={onBack} />
        <div className="space-y-3 px-4"><ErrorBox>{errorText(state.error)}</ErrorBox><OutlineButton onClick={() => reload()}>{t("common.retry")}</OutlineButton></div>
      </div>
    );
  }
  if (status === "empty") {
    return (
      <div>
        <ScreenHeader title={t("rec.title")} subtitle={plotMeta(plot, num, t)} onBack={onBack} />
        <div className="px-4"><RecommendationEmpty plot={plot} onStart={onStart} onPlots={onPlots} /></div>
      </div>
    );
  }

  const crop = t(`crop.${rec.top_crop_key}`);
  const wk = weekOfMonth(rec.planting_start, locale);
  const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const e = rec.estimates;
  const cards = [
    { k: "water", label: t("est.water"), tier: e.water.tier, note: e.water.note[lang] },
    { k: "fert", label: t("est.fert"), tier: e.fertilizer.tier, note: e.fertilizer.note[lang] },
    { k: "seed", label: t("est.seed"), tier: e.seed.tier, note: e.seed.note[lang], extra: e.seed.quantity != null ? t("rec.seedQty", { q: num(e.seed.quantity), unit: e.seed.unit_label[lang] }) : null },
  ];

  return (
    <div className="pb-6">
      <ScreenHeader title={t("rec.title")} subtitle={plotMeta(plot, num, t)} onBack={onBack} />
      <div className="space-y-4 px-4">
        {rec.is_sample_data && <Banner>{t("rec.banner")}</Banner>}

        <div className="rounded-2xl bg-gradient-to-br from-brand to-brand-dark p-5 text-white shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{t("rec.for")}</p>
          <p className="mt-1 font-display text-4xl font-semibold leading-tight">{crop}</p>
          <p className="mt-1 text-sm opacity-95">{t(`rec.top.${rec.top_tier}`)}</p>
          <p className="mt-3 font-mono text-[11px] opacity-85">{t("cm.score", { n: rec.top_score })}</p>
        </div>

        <section>
          <h2 className="display mb-2 text-xl">{t("rec.window")}</h2>
          <div className="rounded-2xl bg-white p-3 border border-line shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] text-muted">{t("rec.start")}</p>
                <p className="font-display text-2xl font-semibold">{t("rec.weekOf", wk)}</p>
                <p className="text-[11px] text-muted">{t("rec.range", { from: day(rec.planting_start), to: day(rec.planting_end) })}</p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${RISK_STYLE[rec.risk_level]}`}>{t(`risk.${rec.risk_level}`)}</span>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">{rec.window_note[lang]}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={t("rec.rain")}>
            <span className="text-[11px] text-muted">{t("rec.rain")}:</span>
            {["kering", "cukup", "lebat"].map((r) => (
              <button key={r} type="button" disabled={state.busy} aria-pressed={rec.rainfall_flag === r} onClick={() => rec.rainfall_flag !== r && reload(r)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${rec.rainfall_flag === r ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
                {t(`rain.${r}`)}
              </button>
            ))}
          </div>
          {state.error && <div className="mt-2"><ErrorBox>{errorText(state.error)}</ErrorBox></div>}
        </section>

        <section>
          <h2 className="display mb-2 text-xl">{t("rec.needs")}</h2>
          <div className="grid grid-cols-3 gap-2">
            {cards.map((c) => (
              <div key={c.k} className="rounded-2xl bg-white p-3 border border-line shadow-sm">
                <p className="text-[11px] font-bold">{c.label}</p>
                <p className="mt-1 text-sm font-bold leading-tight">{t(`est.tier.${c.tier}`)}</p>
                <p className="mt-1 text-[10px] leading-snug text-muted">{c.note}</p>
                {c.extra && <p className="text-[10px] leading-snug text-muted">{c.extra}</p>}
              </div>
            ))}
          </div>
          {e.planting_note && <p className="mt-2 text-[11px] text-muted"><b className="text-ink">{t("rec.plantNote")}:</b> {e.planting_note[lang]}</p>}
        </section>

        <section>
          <h2 className="display mb-2 text-xl">{t("rec.why", { crop: crop.toLowerCase() })}</h2>
          <ul className="space-y-2 rounded-2xl bg-white p-3.5 text-xs border border-line shadow-sm">
            {rec.reasons.map((r) => <li key={r.code} className="flex items-start gap-2"><CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-ok" /><span>{r.text[lang]}</span></li>)}
          </ul>
        </section>

        <p className="text-[11px] text-muted">{t("rec.disclaimer")}</p>
        <PrimaryButton onClick={onNext}>{t("rec.next")}</PrimaryButton>
      </div>
    </div>
  );
}
