import { useEffect, useState } from "react";
import { assetUrl } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { plotStandIn } from "../lib/photos.js";
import { weekOfMonth } from "../lib/recommendation.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { StatStrip } from "../ui/Card.jsx";
import { EmptyState, ErrorState, Loading } from "../ui/Feedback.jsx";
import { AppHeader } from "../ui/Headers.jsx";
import Icon from "../ui/Icon.jsx";

// Screens 7 (mode "data") and 10 (mode "advice"): choose a plot. Everything comes from GET /api/plots,
// which carries each plot's newest reading and newest recommendation.

function useNow(ms = 60000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

function DataBody({ plot, now }) {
  const { t, num, ago } = useI18n();
  const r = plot.latest_reading;
  const sensorText = r ? t(r.is_simulated ? "pick.simActive" : "pick.sensorActive", { ago: ago(r.recorded_at, now) }) : t("pick.noReading");
  const fmt = (v, d, unit = "") => (v == null ? null : `${num(v, d)}${unit}`);
  return (
    <>
      <StatStrip
        items={[
          { label: t("pick.moist"), value: fmt(r?.soil_moisture_pct, 0, "%"), mono: true, accent: true },
          { label: t("metric.soil_temperature_c"), value: fmt(r?.soil_temperature_c, 1, " °C"), mono: true },
          { label: t("metric.soil_ph"), value: fmt(r?.soil_ph, 1), mono: true },
        ]}
      />
      <div className="flex items-center justify-between gap-gutter-sm">
        {plot.photo_count ? (
          <Badge size="sm" dot={!!r} tone={r ? "secondary" : "muted"}>{sensorText}</Badge>
        ) : (
          <Badge size="sm" tone="warning">{t("list.noPhoto")}</Badge>
        )}
        <span className="truncate font-label text-label-sm text-on-surface-variant">
          {plot.photo_count
            ? plot.photo_count === 1 ? t("list.photosOne") : t("list.photos", { n: plot.photo_count })
            : r?.is_simulated ? t("pick.simData") : sensorText}
        </span>
      </div>
    </>
  );
}

function AdviceBody({ plot }) {
  const { t, locale } = useI18n();
  const rec = plot.latest_recommendation;
  let status;
  if (rec?.warning_count) status = <Badge size="sm" tone="warning">{t("pick.warnings", { n: rec.warning_count })}</Badge>;
  else if (!plot.photo_count) status = <Badge size="sm" tone="muted">{t("pick.addPhotoHint")}</Badge>;
  else if (rec) status = <Badge size="sm">{t("pick.noWarnings")}</Badge>;
  else status = <span />;
  return (
    <>
      <div className="flex items-center justify-between gap-gutter-sm rounded-md bg-surface-container-low p-gutter-sm">
        {rec ? (
          <>
            <div className="min-w-0">
              <p className="font-label text-label-sm text-on-surface-variant">{t("pick.best")}</p>
              <p className="truncate font-title text-title-md text-on-surface">
                {t("pick.bestValue", { crop: t(`crop.${rec.top_crop_key}`), week: t("rec.weekOf", weekOfMonth(rec.planting_start, locale, true)) })}
              </p>
            </div>
            <Badge mono>{rec.top_score}/100</Badge>
          </>
        ) : (
          <div className="min-w-0">
            <p className="font-label text-label-sm text-on-surface-variant">{t("pick.noAdvice")}</p>
            <p className="font-title text-title-md text-on-surface">{t("pick.noAdviceBody")}</p>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-gutter-sm">
        {status}
        <span className="shrink-0 font-label text-label-sm text-primary">{t("pick.seeAdvice")}</span>
      </div>
    </>
  );
}

export default function PilihLahan({ mode, plots, loading, error, onRetry, onOpen, onRegister, onHome }) {
  const { t, num } = useI18n();
  const now = useNow();
  const water = (p) => (p.water_source ? t(`waterShort.${p.water_source}`) : null);
  return (
    <div>
      <AppHeader onHome={onHome} kicker={t(`pick.kicker.${mode}`)} title={t("pick.title")} count={loading || error ? null : t("list.plots", { n: plots.length })} />
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24">
        <p className="font-body text-body-md text-on-surface-variant text-pretty">{t(`pick.intro.${mode}`)}</p>
        {loading ? (
          <Loading count={2} height="h-44" />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : plots.length === 0 ? (
          <EmptyState icon="yard" body={t("pick.emptyBody")}>
            <Button icon="add" onClick={onRegister}>{t("list.add")}</Button>
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-gutter-md lg:grid-cols-3">
          {plots.map((p, i) => (
            <a
              key={p.id}
              href={`#/plots/${p.id}`}
              onClick={(e) => { e.preventDefault(); onOpen(p.id); }}
              aria-label={t("pick.open", { name: p.name })}
              className="flex flex-col gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md shadow-sm transition-colors duration-[120ms] ease-state-change hover:bg-surface-container-low"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex min-w-0 items-center gap-gutter-sm">
                  <img src={assetUrl(p.photo_url) ?? plotStandIn(i)} alt="" className="h-14 w-14 shrink-0 rounded-md border border-outline-variant object-cover" />
                  <div className="min-w-0">
                    <h2 className="truncate font-sans text-headline-sm text-on-surface">{p.name}</h2>
                    <p className="truncate font-body text-body-sm text-on-surface-variant">
                      {[p.village, p.area_m2 != null && `${num(p.area_m2)} m²`, water(p)].filter(Boolean).join(" · ") || t("list.noDetail")}
                    </p>
                  </div>
                </div>
                <Icon name="chevron_right" className="text-[22px] text-primary" />
              </div>
              {mode === "data" ? <DataBody plot={p} now={now} /> : <AdviceBody plot={p} />}
            </a>
          ))}
          </div>
        )}
      </main>
    </div>
  );
}
