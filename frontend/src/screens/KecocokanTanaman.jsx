import { useEffect, useState } from "react";
import { getPlot, runSuitability } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { shared } from "../lib/plotMeta.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { Collapsible, ProgressBar } from "../ui/Card.jsx";
import { EmptyState, ErrorState, Loading } from "../ui/Feedback.jsx";
import { TwoCol } from "../ui/Layout.jsx";
import { BackHeader } from "../ui/Headers.jsx";

// Screen 11: every seeded crop ranked from most to least suitable. Opening the screen scores the plot again,
// so the list always uses the newest sensor values.

// Badge tone and bar colour per tier, from the Stitch design.
const TIER = {
  sangat_cocok: { badge: "secondary", bar: "bg-primary" },
  cocok: { badge: "secondary", bar: "bg-secondary" },
  cukup: { badge: "surface", bar: "bg-outline" },
  kurang_cocok: { badge: "warning", bar: "bg-warning" },
};

function ModelPanel({ model }) {
  const { t, num, lang } = useI18n();
  if (!model) return null;
  if (!model.used) {
    return <p className="rounded-lg bg-surface-container p-gutter-md font-body text-body-sm text-on-surface-variant">{t(`cm.modelOff.${model.reason ?? "off"}`)}</p>;
  }
  const w = Math.round(model.weight * 100);
  return (
    <Collapsible icon="science" title={t("cm.modelTitle")} subtitle={t("cm.modelHint")}>
      <p className="font-body text-body-sm text-on-surface-variant">{t("cm.modelBody")}</p>
      <ol className="flex flex-col divide-y divide-outline-variant">
        {model.top.map((m) => (
          <li key={m.class} className="flex items-center gap-gutter-sm py-2">
            <span className="min-w-0 flex-1 truncate font-body text-body-md text-on-surface">
              {lang === "id" ? m.name_id : m.class}
              {!m.crop_key && <span className="ml-1.5 font-label text-label-sm text-outline">({t("cm.modelNoGuide")})</span>}
            </span>
            <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">{num(m.probability * 100, 0)}%</span>
          </li>
        ))}
      </ol>
      <p className="font-body text-body-sm text-on-surface-variant">{t("cm.modelBlend", { rule: 100 - w, model: w })} {t("cm.modelRain", { mm: num(model.rainfall_assumed_mm, 0) })}</p>
      <p className="rounded-lg bg-warning-container p-gutter-sm font-body text-body-sm text-on-warning-container">{t("cm.modelCaveat")}</p>
    </Collapsible>
  );
}

export default function KecocokanTanaman({ plotId, onBack, onNext, onWarnings, onStart }) {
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

  const { plot } = state;
  const subtitle = plot && (plot.area_m2 != null ? t("cm.subtitle", { name: plot.name, area: `${num(plot.area_m2)} m²` }) : plot.name);
  const warnCount = plot?.latest_recommendation?.warning_count;
  const header = (
    <BackHeader
      title={t("cm.title")}
      subtitle={subtitle}
      onBack={onBack}
      backLabel={t("cm.backLabel")}
      right={warnCount ? (
        <button type="button" onClick={onWarnings} className="shrink-0 rounded-full bg-warning-container px-3 py-1.5 font-label text-label-md text-on-warning-container">
          {t("cm.warnChip", { n: warnCount })}
        </button>
      ) : null}
    />
  );

  if (state.status === "loading") {
    return <div>{header}<main className="px-gutter-md lg:px-0 py-gutter-md"><Loading count={4} height="h-24" caption={t("cm.running")} /></main></div>;
  }
  if (state.status === "error") {
    return (
      <div>
        {header}
        <main className="px-gutter-md lg:px-0 py-gutter-md">
          {state.error.code === "no_inputs" ? (
            <EmptyState icon="lightbulb" title={t("cm.empty")} body={t("cm.emptyBody")}>
              <Button onClick={onStart}>{t("cm.toAnalysis")}</Button>
            </EmptyState>
          ) : (
            <ErrorState message={errorText(state.error)} onRetry={load} />
          )}
        </main>
      </div>
    );
  }

  const { run } = state;
  const model = run.inputs?.model;
  const parts = run.factors_used.map((f) => t(f === "temperature" ? `factor.temperature.${run.inputs.temperature_source ?? "soil"}` : `factor.${f}`));
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(parts);

  return (
    <div>
      {header}
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24 pt-gutter-md">
        <TwoCol
          left={<>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">{t("cm.intro")}</p>
            <ol className="flex flex-col gap-gutter-sm">
              {run.items.map((it, idx) => {
                const tier = TIER[it.tier] ?? TIER.cukup;
                const first = idx === 0;
                const weak = it.tier === "kurang_cocok";
                const pc = model?.used ? model.per_crop?.[it.crop_key] : null;
                const name = t(`crop.${it.crop_key}`);
                return (
                  <li key={it.crop_key} className={`flex flex-col gap-gutter-sm rounded-xl bg-surface-container-lowest p-gutter-md ${first ? "border-2 border-primary shadow-sm" : "border border-outline-variant"}`}>
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex min-w-0 items-center gap-gutter-sm">
                        <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-mono-sm ${first ? "bg-primary text-on-primary" : `bg-surface-container ${weak ? "text-on-surface-variant" : "text-on-surface"}`}`}>{it.rank}</span>
                        <h2 className="truncate font-sans text-headline-sm text-on-surface">{name}</h2>
                      </div>
                      <Badge tone={tier.badge}>{t(`tier.${it.tier}`)}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-on-surface-variant">
                      <span className="font-body text-body-sm">{t("cm.match")}</span>
                      <span className={`font-mono text-mono-md tabular-nums ${first ? "text-primary" : weak ? "text-on-surface-variant" : "text-on-surface"}`}>{it.score} / 100</span>
                    </div>
                    <ProgressBar percent={it.score} color={tier.bar} label={name} />
                    {pc && <p className="font-mono text-mono-sm text-outline">{t("cm.parts", { rule: pc.rule_score, model: pc.model_score })}</p>}
                  </li>
                );
              })}
            </ol>
          </>}
          right={<>
            <p className="font-body text-body-sm text-on-surface-variant text-pretty">{t("cm.basis", { list })} {t("cm.refNote")}</p>
            <Button onClick={onNext}>{t("cm.next")}</Button>
            <ModelPanel model={model} />
          </>}
        />
      </main>
    </div>
  );
}
