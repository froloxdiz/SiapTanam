import { useEffect, useState } from "react";
import { getPlot, runSuitability } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { plotMeta, shared } from "./plotMeta.js";
import { Banner, Chip, ErrorBox, OutlineButton, PrimaryButton, ScreenHeader } from "./ui.jsx";

export const TIER_STYLE = {
  sangat_cocok: { tone: "mint", bar: "#015c55" },
  cocok: { tone: "mint", bar: "#0e766f" },
  cukup: { tone: "grey", bar: "#6f7877" },
  kurang_cocok: { tone: "warn", bar: "#c9871a" },
};

function ModelPanel({ model, cropName }) {
  const { t, num, lang } = useI18n();
  if (!model) return null;
  if (!model.used) {
    return <p className="rounded-xl bg-surface px-3 py-2.5 text-xs text-muted">{t(`cm.modelOff.${model.reason ?? "off"}`)}</p>;
  }
  const w = Math.round(model.weight * 100);
  return (
    <section className="space-y-2 rounded-2xl border border-line bg-white p-3.5">
      <h2 className="display text-lg leading-tight">{t("cm.modelTitle")}</h2>
      <p className="text-xs text-muted">{t("cm.modelBody")}</p>
      <ol className="space-y-1.5">
        {model.top.map((m) => (
          <li key={m.class} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{lang === "id" ? m.name_id : m.class}{!m.crop_key && <span className="ml-1.5 text-[11px] text-outline">({t("cm.modelNoGuide")})</span>}</span>
            <span className="font-mono text-xs font-semibold">{num(m.probability * 100, 0)}%</span>
          </li>
        ))}
      </ol>
      <p className="text-[11px] text-muted">{t("cm.modelBlend", { rule: 100 - w, model: w })} {t("cm.modelRain", { mm: num(model.rainfall_assumed_mm, 0) })}</p>
      <p className="rounded-lg bg-warn-bg px-2.5 py-2 text-[11px] font-medium text-warn-ink">{t("cm.modelCaveat")}</p>
    </section>
  );
}

// Screen 4b: every seeded crop ranked from most to least suitable. Visiting the screen scores the plot again,
// so the list always uses the newest sensor values.
export default function CropMatch({ plotId, onBack, onNext, onStart }) {
  const { t, num, errorText, locale } = useI18n();
  const [state, setState] = useState({ status: "loading" });

  const load = () => {
    setState({ status: "loading" });
    shared(`4b-${plotId}`, async () => {
      try {
        const [plot, run] = await Promise.all([getPlot(plotId), runSuitability(plotId)]);
        return { status: "ready", plot, run };
      } catch (error) {
        const plot = await getPlot(plotId).catch(() => null);
        return { status: "error", error, plot };
      }
    }).then(setState);
  };
  useEffect(load, [plotId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.status === "loading") {
    return (
      <div aria-busy="true">
        <ScreenHeader title={t("cm.title")} onBack={onBack} />
        <div className="space-y-3 px-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-white" />)}
          <p className="text-center text-xs text-muted">{t("cm.running")}</p>
        </div>
      </div>
    );
  }
  if (state.status === "error") {
    const noInputs = state.error.code === "no_inputs";
    return (
      <div>
        <ScreenHeader title={t("cm.title")} subtitle={plotMeta(state.plot, num, t)} onBack={onBack} />
        <div className="space-y-3 px-4">
          {noInputs ? (
            <div className="space-y-2 rounded-2xl border border-dashed border-line bg-white p-5 text-center">
              <p className="font-bold">{t("cm.empty")}</p>
              <p className="text-sm text-muted">{t("cm.emptyBody")}</p>
              <PrimaryButton onClick={onStart}>{t("cm.toAnalysis")}</PrimaryButton>
            </div>
          ) : (
            <><ErrorBox>{errorText(state.error)}</ErrorBox><OutlineButton onClick={load}>{t("common.retry")}</OutlineButton></>
          )}
        </div>
      </div>
    );
  }

  const { plot, run } = state;
  const model = run.inputs?.model;
  const parts = run.factors_used.map((f) => t(f === "temperature" ? `factor.temperature.${run.inputs.temperature_source ?? "soil"}` : `factor.${f}`));
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(parts);
  return (
    <div className="pb-6">
      <ScreenHeader title={t("cm.title")} subtitle={plotMeta(plot, num, t)} onBack={onBack} />
      <div className="space-y-4 px-4">
        {run.is_sample_data && <Banner>{t(model?.used ? "cm.bannerModel" : "cm.banner")}</Banner>}
        <p className="text-xs text-muted">{t("cm.intro")}</p>

        <ol className="space-y-3">
          {run.items.map((it, idx) => {
            const st = TIER_STYLE[it.tier];
            const pc = model?.used ? model.per_crop[it.crop_key] : null;
            return (
              <li key={it.crop_key} className={`rounded-2xl border bg-white p-3.5 shadow-sm ${idx === 0 ? "border-brand" : "border-line"}`}>
                <div className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold ${idx === 0 ? "bg-brand text-white" : "bg-surface text-muted"}`}>{it.rank}</span>
                  <p className="min-w-0 flex-1 truncate font-display text-xl font-semibold">{t(`crop.${it.crop_key}`)}</p>
                  <Chip tone={st.tone}>{t(`tier.${it.tier}`)}</Chip>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <p className="text-xs text-muted">{t("cm.match")}</p>
                  <p className="font-mono text-sm font-semibold">{it.score} / 100</p>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={it.score} aria-valuemin={0} aria-valuemax={100} aria-label={t(`crop.${it.crop_key}`)}>
                  <div className="h-full rounded-full" style={{ width: `${it.score}%`, background: st.bar }} />
                </div>
                {pc && <p className="mt-1.5 font-mono text-[11px] text-outline">{t("cm.parts", { rule: pc.rule_score, model: pc.model_score })}</p>}
              </li>
            );
          })}
        </ol>

        <ModelPanel model={model} />
        <p className="text-[11px] text-muted">{t("cm.basis", { list })} {t("cm.refNote")}</p>
        <PrimaryButton onClick={onNext}>{t("cm.next")}</PrimaryButton>
      </div>
    </div>
  );
}
