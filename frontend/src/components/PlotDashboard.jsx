import { useCallback, useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { assetUrl, getPhotos, getPlot, getReadings, simulateReadings } from "../api.js";
import { DeletePhotoPanel } from "./DeletePhoto.jsx";
import { useI18n } from "../i18n.jsx";
import { plotSubtitle } from "./PlotList.jsx";
import { Banner, BoltIcon, Chip, DropIcon, ErrorBox, FlaskIcon, CloudRainIcon, PrimaryButton, RefreshIcon, ScreenHeader, SunIcon, ThermoIcon, WindIcon } from "./ui.jsx";

// `describe` gives a short neutral word for a value, for example "Slightly acidic". It is not advice.
export const METRICS = [
  { key: "soil_moisture_pct", unit: "%", digits: 0, Icon: DropIcon,
    describe: (v) => (v < 25 ? "desc.moist.dry" : v < 45 ? "desc.moist.low" : v < 70 ? "desc.moist.ok" : "desc.moist.wet") },
  { key: "soil_temperature_c", unit: "°C", digits: 1, Icon: ThermoIcon },
  { key: "soil_ph", unit: "", digits: 1, Icon: FlaskIcon,
    describe: (v) => (v < 5.5 ? "desc.ph.acid" : v < 6.5 ? "desc.ph.slight" : v <= 7.5 ? "desc.ph.neutral" : "desc.ph.base") },
  { key: "rainfall_mm", unit: "mm", digits: 1, Icon: CloudRainIcon,
    describe: (v) => (v <= 0 ? "desc.rain.none" : v < 5 ? "desc.rain.light" : v < 20 ? "desc.rain.mid" : "desc.rain.heavy") },
  { key: "air_temperature_c", unit: "°C", digits: 1, Icon: ThermoIcon },
  { key: "air_humidity_pct", unit: "%", digits: 0, Icon: WindIcon },
  { key: "light_lux", unit: "lux", digits: 0, Icon: SunIcon,
    describe: (v) => (v < 2000 ? "desc.light.dark" : v < 20000 ? "desc.light.mid" : "desc.light.bright") },
  { key: "soil_ec_ms_cm", unit: "mS/cm", digits: 2, Icon: BoltIcon, hint: "desc.ec" },
];

const REFRESH_MS = 10000;

function MetricCard({ m, latest, active, onSelect }) {
  const { t, num } = useI18n();
  const v = latest[m.key];
  const sub = v == null ? null : m.describe ? t(m.describe(v)) : m.hint ? t(m.hint) : null;
  return (
    <button type="button" onClick={onSelect} aria-pressed={active} className={`rounded-2xl bg-white p-3 text-left border border-line shadow-sm ring-2 ${active ? "ring-brand" : "ring-transparent"}`}>
      <m.Icon className="h-4 w-4 text-brand" />
      <p className="mt-1 font-mono text-2xl font-semibold leading-none">
        {v == null ? "-" : num(v, m.digits)}
        {v != null && m.unit && <span className="ml-0.5 text-xs font-medium text-muted">{m.unit}</span>}
      </p>
      <p className="mt-1.5 text-xs font-semibold">{t(`metric.${m.key}`)}</p>
      {sub && <p className="text-[11px] text-muted">{sub}</p>}
    </button>
  );
}

function SensorSection({ plotId }) {
  const { t, num, stamp, dateLong, timeOnly, ago, errorText } = useI18n();
  const [rows, setRows] = useState(null); // null = still loading
  const [error, setError] = useState(null);
  const [metric, setMetric] = useState(METRICS[0].key);
  const [now, setNow] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);

  // No IoT hardware yet: the server first brings the simulated readings up to date (the first call fills 48 hours),
  // so the values are there the moment the screen opens. With SENSOR_SIMULATION=off this changes nothing.
  const load = useCallback(() => {
    setRefreshing(true);
    simulateReadings(plotId)
      .catch(() => null)
      .then(() => getReadings(plotId))
      .then((r) => { setRows(r); setError(null); setNow(Date.now()); })
      .catch((e) => setError(e))
      .finally(() => setRefreshing(false));
  }, [plotId]);

  useEffect(() => {
    setRows(null);
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const active = METRICS.find((m) => m.key === metric);
  const chartData = useMemo(
    () => (rows ?? []).slice().reverse().map((r) => ({ at: r.recorded_at, v: r[metric] })).filter((d) => d.v != null),
    [rows, metric]
  );

  if (rows === null && !error) {
    return <div aria-busy="true" className="grid grid-cols-2 gap-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />)}</div>;
  }
  if (error && rows === null) {
    return (
      <div className="space-y-2 rounded-2xl bg-white p-4 text-center">
        <ErrorBox>{errorText(error)}</ErrorBox>
        <button onClick={load} className="font-semibold text-brand underline">{t("common.retry")}</button>
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white p-5 text-center">
        <p className="font-semibold">{t("dash.empty")}</p>
        <p className="mt-1 text-xs text-muted">{t("dash.emptyHint")}</p>
        <code className="mt-3 block rounded-lg bg-cream px-3 py-2 text-left text-[11px]">python scripts/simulate_sensors.py --plot-id {plotId}</code>
        <button onClick={load} disabled={refreshing} className="mt-3 text-sm font-semibold text-brand underline">{refreshing ? t("dash.checking") : t("dash.checkAgain")}</button>
      </div>
    );
  }

  const latest = rows[0];
  const simulated = (latest.device_id ?? "").startsWith("sim-");
  return (
    <>
      {simulated && <Banner>{t("dash.simBanner")}</Banner>}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 border border-line shadow-sm">
        <div className="min-w-0">
          <p className="text-[11px] text-muted">{t("dash.lastIn")}</p>
          <p className="truncate font-display text-lg font-semibold leading-snug">{dateLong(latest.recorded_at)}</p>
          <p className="truncate text-[11px] text-muted">{t("dash.at", { time: timeOnly(latest.recorded_at) })} · {ago(latest.recorded_at, now)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Chip tone={simulated ? "warn" : "ok"}>{simulated ? t("dash.simBadge") : t("dash.realData")}</Chip>
            <Chip tone="grey">{t("dash.every")}</Chip>
          </div>
        </div>
        <button type="button" onClick={load} disabled={refreshing} aria-label={t("common.refresh")} className="rounded-full border border-brand p-2 text-brand">
          <RefreshIcon className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>
      {error && <ErrorBox>{t("dash.updateFailed", { msg: errorText(error) })}</ErrorBox>}

      <section>
        <h2 className="display mb-2 text-xl">{t("dash.conditions")}</h2>
        <div className="grid grid-cols-2 gap-3">
          {METRICS.map((m) => <MetricCard key={m.key} m={m} latest={latest} active={metric === m.key} onSelect={() => setMetric(m.key)} />)}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-3 border border-line shadow-sm">
        <p className="mb-2 text-sm font-semibold">{t(`metric.${active.key}`)} {active.unit && `(${active.unit})`}</p>
        {chartData.length < 2 ? (
          <p className="py-10 text-center text-xs text-muted">{t("dash.chartNeeds")}</p>
        ) : (
          <div className="h-48" role="img" aria-label={t("dash.chartLabel", { name: t(`metric.${active.key}`) })}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ left: -14, right: 8, top: 4 }}>
                <CartesianGrid stroke="#e9e6db" vertical={false} />
                <XAxis dataKey="at" tickFormatter={timeOnly} minTickGap={40} tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
                <Tooltip labelFormatter={stamp} formatter={(v) => [`${num(v, active.digits)} ${active.unit}`, t(`metric.${active.key}`)]} />
                <Line type="monotone" dataKey="v" stroke="#1f6b47" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="overflow-x-auto rounded-2xl bg-white border border-line shadow-sm">
        <table className="w-full min-w-[40rem] text-xs">
          <caption className="px-3 pt-3 text-left text-sm font-bold">{t("dash.history")}</caption>
          <thead className="text-left text-[11px] text-muted">
            <tr><th className="px-3 py-2">{t("dash.time")}</th>{METRICS.map((m) => <th key={m.key} className="px-2 py-2">{t(`metric.${m.key}`)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(0, 10).map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="whitespace-nowrap px-3 py-2">{stamp(r.recorded_at)}</td>
                {METRICS.map((m) => <td key={m.key} className="px-2 py-2">{r[m.key] == null ? "-" : num(r[m.key], m.digits)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function PhotoGallery({ plot, photos, onAddPhoto, onDeleted }) {
  const { t, dateShort } = useI18n();
  const [broken, setBroken] = useState({});
  const [confirmId, setConfirmId] = useState(null); // the photo waiting for the delete confirmation
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold">{t("dash.photos", { n: photos.length })}</h2>
        <button type="button" onClick={onAddPhoto} className="text-xs font-semibold text-brand underline">{t("dash.addPhoto")}</button>
      </div>
      {photos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-white p-4 text-center text-xs text-muted">{t("dash.noPhotos")}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((ph) => (
            <li key={ph.id}>
              {broken[ph.id] ? (
                <div className="flex aspect-square items-center justify-center rounded-xl bg-white p-1 text-center text-[10px] text-muted">{t("dash.photoBroken")}</div>
              ) : (
                <img src={assetUrl(ph.url)} alt={t("dash.photoAlt", { name: plot.name })} onError={() => setBroken((b) => ({ ...b, [ph.id]: true }))} className="aspect-square w-full rounded-xl object-cover" />
              )}
              <p className="mt-0.5 text-center text-[10px] text-muted">{dateShort(ph.created_at)}</p>
              <button type="button" onClick={() => setConfirmId(ph.id)} aria-label={`${t("photo.delete")} (${dateShort(ph.created_at)})`} className="mx-auto block text-[10px] font-semibold text-danger underline">{t("common.remove")}</button>
            </li>
          ))}
        </ul>
      )}
      {confirmId && (
        <div className="mt-2">
          <DeletePhotoPanel plotId={plot.id} photoId={confirmId} onCancel={() => setConfirmId(null)} onDeleted={() => { onDeleted(confirmId); setConfirmId(null); }} />
        </div>
      )}
    </section>
  );
}

export default function PlotDashboard({ plotId, refreshKey, onBack, onAddPhoto, onAdvice, onPhotosChanged }) {
  const { t, has, num, dateShort, errorText } = useI18n();
  const [plot, setPlot] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPlot(null); setError(null);
    Promise.all([getPlot(plotId), getPhotos(plotId)])
      .then(([p, ph]) => { setPlot(p); setPhotos(ph); })
      .catch(setError);
  }, [plotId, refreshKey]);

  if (error) return (<div><ScreenHeader title={t("dash.fallbackTitle")} onBack={onBack} /><div className="px-4"><ErrorBox>{errorText(error)}</ErrorBox></div></div>);
  if (!plot) return (<div><ScreenHeader title={t("common.loading")} onBack={onBack} /><div className="px-4"><div className="h-40 animate-pulse rounded-2xl bg-white" /></div></div>);

  const sub = [plot.village, plot.area_m2 != null && `${num(plot.area_m2)} m²`, plot.elevation_mdpl != null && t("dash.elevValue", { n: num(plot.elevation_mdpl) }), plot.landmark || plot.location_text].filter(Boolean).join(" · ");
  return (
    <div className="pb-6">
      <ScreenHeader title={plot.name} subtitle={sub} onBack={onBack} />
      <div className="space-y-4 px-4">
        <SensorSection plotId={plot.id} />
        <PhotoGallery plot={plot} photos={photos} onAddPhoto={onAddPhoto} onDeleted={(id) => { setPhotos((list) => list.filter((p) => p.id !== id)); onPhotosChanged?.(); }} />
        <section className="space-y-2 rounded-2xl bg-white p-3 border border-line shadow-sm">
          <h2 className="text-sm font-bold">{t("dash.advice")}</h2>
          <p className="text-xs text-muted">{t("dash.adviceBody")}</p>
          <PrimaryButton onClick={onAdvice}>{t("dash.adviceBtn")}</PrimaryButton>
        </section>
        <section className="rounded-2xl bg-white p-3 text-xs border border-line shadow-sm">
          <h2 className="mb-2 text-sm font-bold">{t("dash.details")}</h2>
          <dl className="grid grid-cols-2 gap-3">
            <div><dt className="text-muted">{t("list.prevCrop")}</dt><dd className="font-medium">{plot.previous_crop ? (has(`crop.${plot.previous_crop}`) ? t(`crop.${plot.previous_crop}`) : plot.previous_crop) : "-"}</dd></div>
            <div><dt className="text-muted">{t("list.water")}</dt><dd className="font-medium">{plot.water_source ? t(`water.${plot.water_source}`) : "-"}</dd></div>
            <div><dt className="text-muted">{t("dash.elev")}</dt><dd className="font-medium">{plot.elevation_mdpl != null ? t("dash.elevValue", { n: num(plot.elevation_mdpl) }) : "-"}</dd></div>
            <div><dt className="text-muted">{t("dash.coords")}</dt><dd className="font-medium">{plot.latitude != null ? `${plot.latitude}, ${plot.longitude}` : "-"}</dd></div>
            <div><dt className="text-muted">{t("dash.created")}</dt><dd className="font-medium">{dateShort(plot.created_at)}</dd></div>
          </dl>
          {plot.notes && <p className="mt-3 border-t border-line pt-3 text-muted"><span className="font-semibold text-ink">{t("dash.notes")}: </span>{plot.notes}</p>}
        </section>
      </div>
    </div>
  );
}
