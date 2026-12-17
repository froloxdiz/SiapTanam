import { useCallback, useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { assetUrl, getPhotos, getPlot, getReadings, simulateReadings } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { cropLabel } from "../lib/plotMeta.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { Card, Collapsible } from "../ui/Card.jsx";
import DeletePhotoPanel, { DeletePlotPanel } from "../ui/DeletePhotoPanel.jsx";
import { Banner, EmptyState, ErrorBox, ErrorState, Loading, Skeleton } from "../ui/Feedback.jsx";
import { TwoCol } from "../ui/Layout.jsx";
import { BackHeader, HeaderIconButton } from "../ui/Headers.jsx";
import Icon from "../ui/Icon.jsx";

// Screen 8: Data lahan. Sensor values (simulated until IoT hardware arrives), the soil photos, and, below the
// Stitch layout, the chart and history table, EC and the plot details.

const METRICS = [
  { key: "soil_moisture_pct", unit: "%", digits: 0 },
  { key: "soil_temperature_c", unit: "°C", digits: 1 },
  { key: "soil_ph", unit: "", digits: 1 },
  { key: "rainfall_mm", unit: "mm", digits: 1 },
  { key: "air_temperature_c", unit: "°C", digits: 1 },
  { key: "air_humidity_pct", unit: "%", digits: 0 },
  { key: "light_lux", unit: "lx", digits: 0 },
  { key: "soil_ec_ms_cm", unit: "mS/cm", digits: 2 },
];
const BY_KEY = Object.fromEntries(METRICS.map((m) => [m.key, m]));
const REFRESH_MS = 10000;
const ACTIVE_MS = 2 * 3600e3; // a sensor that sent nothing for 2 hours is shown as inactive
const lightDesc = (v) => (v < 2000 ? "desc.light.dark" : v < 20000 ? "desc.light.mid" : "desc.light.bright");
const jakartaDay = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

function useValue() {
  const { num } = useI18n();
  return (row, key) => {
    const v = row?.[key];
    const m = BY_KEY[key];
    return v == null ? "-" : `${num(v, m.digits)}${m.unit ? (m.unit === "%" ? "%" : ` ${m.unit}`) : ""}`;
  };
}

function Tile({ icon, value, label, caption }) {
  return (
    <div className="flex flex-col gap-gutter-xs rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md">
      <Icon name={icon} className="text-[22px] text-primary" />
      <p className="whitespace-nowrap font-mono text-mono-lg text-on-surface tabular-nums">{value}</p>
      <p className="font-title text-title-md text-on-surface">{label}</p>
      <p className="font-body text-body-sm text-on-surface-variant">{caption}</p>
    </div>
  );
}

function RowCard({ title, caption, value }) {
  return (
    <Card className="flex items-center justify-between gap-gutter-md">
      <div className="min-w-0">
        <p className="font-title text-title-md text-on-surface">{title}</p>
        <p className="font-body text-body-sm text-on-surface-variant">{caption}</p>
      </div>
      <p className="whitespace-nowrap font-mono text-mono-lg text-on-surface tabular-nums">{value}</p>
    </Card>
  );
}

function ChartAndHistory({ rows }) {
  const { t, num, stamp, timeOnly } = useI18n();
  const [metric, setMetric] = useState(METRICS[0].key);
  const active = BY_KEY[metric];
  const data = useMemo(() => rows.slice().reverse().map((r) => ({ at: r.recorded_at, v: r[metric] })).filter((d) => d.v != null), [rows, metric]);
  return (
    <Collapsible icon="monitoring" title={t("dash.chartTitle")} subtitle={t("dash.chartHint")}>
      <div className="flex flex-wrap gap-gutter-sm" role="group" aria-label={t("dash.chartTitle")}>
        {METRICS.map((m) => (
          <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}
            className={`rounded-full px-3 py-1.5 font-label text-label-md transition-colors duration-[120ms] ${metric === m.key ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface hover:bg-surface-container"}`}>
            {t(`metric.${m.key}`)}
          </button>
        ))}
      </div>
      {data.length < 2 ? (
        <p className="py-gutter-xl text-center font-body text-body-sm text-on-surface-variant">{t("dash.chartNeeds")}</p>
      ) : (
        <div className="h-48" role="img" aria-label={t("dash.chartLabel", { name: t(`metric.${metric}`) })}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ left: -14, right: 8, top: 4 }}>
              <CartesianGrid stroke="#e6e9e7" vertical={false} />
              <XAxis dataKey="at" tickFormatter={timeOnly} minTickGap={40} tick={{ fontSize: 10, fill: "#3e4947" }} stroke="#bdc9c6" />
              <YAxis tick={{ fontSize: 10, fill: "#3e4947" }} domain={["auto", "auto"]} stroke="#bdc9c6" />
              <Tooltip labelFormatter={stamp} formatter={(v) => [`${num(v, active.digits)} ${active.unit}`, t(`metric.${metric}`)]} />
              <Line type="monotone" dataKey="v" stroke="#005c55" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="-mx-gutter-md overflow-x-auto">
        <table className="w-full min-w-[40rem] font-body text-body-sm">
          <caption className="px-gutter-md pb-gutter-sm text-left font-title text-title-md text-on-surface">{t("dash.history")}</caption>
          <thead className="text-left font-label text-label-sm text-on-surface-variant">
            <tr><th className="px-gutter-md py-2">{t("dash.time")}</th>{METRICS.map((m) => <th key={m.key} className="px-2 py-2">{t(`metric.${m.key}`)}</th>)}</tr>
          </thead>
          <tbody className="font-mono text-mono-sm tabular-nums">
            {rows.slice(0, 10).map((r) => (
              <tr key={r.id} className="border-t border-outline-variant">
                <td className="whitespace-nowrap px-gutter-md py-2">{stamp(r.recorded_at)}</td>
                {METRICS.map((m) => <td key={m.key} className="px-2 py-2">{r[m.key] == null ? "-" : num(r[m.key], m.digits)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Collapsible>
  );
}

function Sensors({ rows, now }) {
  const { t, num, dateLong, timeOnly, ago } = useI18n();
  const value = useValue();
  const latest = rows[0];
  const simulated = (latest.device_id ?? "").startsWith("sim-");
  const active = now - new Date(latest.recorded_at) < ACTIVE_MS;
  // Each reading holds the rain of its own 30-minute slot, so "today" is the sum of today's readings (Jakarta time).
  const today = jakartaDay(now);
  const rainRows = rows.filter((r) => r.rainfall_mm != null && jakartaDay(r.recorded_at) === today);
  const rainToday = rainRows.length ? `${num(rainRows.reduce((s, r) => s + r.rainfall_mm, 0), 1)} mm` : "-";

  return (
    <>
      {simulated && <Banner lead={t("dash.sampleLead")}>{t("dash.sampleBody")}</Banner>}
      <Card className="flex items-center justify-between gap-gutter-sm">
        <div className="min-w-0">
          <p className="font-label text-label-sm text-on-surface-variant">{t("dash.lastIn")}</p>
          <p className="font-title text-title-md text-on-surface">{dateLong(latest.recorded_at)}</p>
          <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{t("dash.timeAgo", { time: timeOnly(latest.recorded_at), ago: ago(latest.recorded_at, now) })}</p>
        </div>
        <Badge dot={active} tone={active ? "secondary" : "muted"}>{active ? t("dash.active") : t("dash.inactive")}</Badge>
      </Card>

      <section className="flex flex-col gap-gutter-sm">
        <h2 className="font-sans text-headline-sm text-on-surface">{t("dash.conditions")}</h2>
        <div className="grid grid-cols-2 gap-gutter-sm">
          <Tile icon="water_drop" value={value(latest, "soil_moisture_pct")} label={t("metric.soil_moisture_pct")} caption={t("dash.cap.moist")} />
          <Tile icon="thermostat" value={value(latest, "soil_temperature_c")} label={t("metric.soil_temperature_c")} caption={t("dash.cap.soilTemp")} />
          <Tile icon="science" value={value(latest, "soil_ph")} label={t("metric.soil_ph")} caption={t("dash.cap.ph")} />
          <Tile icon="rainy" value={rainToday} label={t("metric.rainfall_mm")} caption={t("dash.cap.rain")} />
        </div>
        <Card className="grid grid-cols-2 gap-gutter-md">
          <div>
            <Icon name="device_thermostat" className="text-[20px] text-primary" />
            <p className="whitespace-nowrap font-mono text-mono-lg text-on-surface tabular-nums">{value(latest, "air_temperature_c")}</p>
            <p className="font-body text-body-sm text-on-surface-variant">{t("metric.air_temperature_c")}</p>
          </div>
          <div>
            <Icon name="humidity_percentage" className="text-[20px] text-primary" />
            <p className="whitespace-nowrap font-mono text-mono-lg text-on-surface tabular-nums">{value(latest, "air_humidity_pct")}</p>
            <p className="font-body text-body-sm text-on-surface-variant">{t("metric.air_humidity_pct")}</p>
          </div>
        </Card>
        <RowCard title={t("metric.light_lux")} caption={latest.light_lux != null ? t(lightDesc(latest.light_lux)) : "-"} value={value(latest, "light_lux")} />
        <RowCard title={t("metric.soil_ec_ms_cm")} caption={t("desc.ec")} value={value(latest, "soil_ec_ms_cm")} />
      </section>
    </>
  );
}

function Photos({ plot, photos, onAddPhoto, onDeleted }) {
  const { t, dateShort, locale } = useI18n();
  const [broken, setBroken] = useState({});
  const [confirmId, setConfirmId] = useState(null);
  const short = (iso) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
  return (
    <section className="flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-sans text-headline-sm text-on-surface">{t("dash.photos", { n: photos.length })}</h2>
        <button type="button" onClick={onAddPhoto} className="font-label text-label-md text-primary hover:underline">{t("dash.addPhoto")}</button>
      </div>
      {photos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-gutter-md text-center font-body text-body-sm text-on-surface-variant">{t("dash.noPhotos")}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-gutter-sm">
          {photos.map((ph) => (
            <li key={ph.id} className="flex flex-col gap-1">
              {broken[ph.id] ? (
                <div className="flex h-24 items-center justify-center rounded-md border border-outline-variant bg-surface-container-low p-1 text-center font-body text-label-sm text-on-surface-variant">{t("dash.photoBroken")}</div>
              ) : (
                <img src={assetUrl(ph.url)} alt={t("dash.photoAlt", { name: plot.name })} onError={() => setBroken((b) => ({ ...b, [ph.id]: true }))} className="h-24 w-full rounded-md border border-outline-variant object-cover" />
              )}
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-mono-sm text-on-surface-variant">{short(ph.created_at)}</span>
                <button type="button" onClick={() => setConfirmId(ph.id)} aria-label={`${t("photo.delete")} (${dateShort(ph.created_at)})`} className="rounded-full p-1 text-on-surface-variant hover:text-error">
                  <Icon name="delete" className="text-[16px]" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {confirmId && (
        <DeletePhotoPanel plotId={plot.id} photoId={confirmId} onCancel={() => setConfirmId(null)} onDeleted={() => { onDeleted(confirmId); setConfirmId(null); }} />
      )}
    </section>
  );
}

function Details({ plot }) {
  const { t, has, num, dateShort } = useI18n();
  const rows = [
    [t("list.prevCrop"), cropLabel(plot.previous_crop, t, has) ?? "-"],
    [t("list.water"), plot.water_source ? t(`water.${plot.water_source}`) : "-"],
    [t("dash.elev"), plot.elevation_mdpl != null ? t("dash.elevValue", { n: num(plot.elevation_mdpl) }) : "-"],
    [t("dash.coords"), plot.latitude != null ? `${plot.latitude}, ${plot.longitude}` : "-"],
    [t("dash.created"), dateShort(plot.created_at)],
  ];
  return (
    <Collapsible icon="info" title={t("dash.details")} subtitle={t("dash.detailsHint")}>
      <dl className="flex flex-col divide-y divide-outline-variant">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-gutter-sm py-2.5">
            <dt className="font-body text-body-md text-on-surface-variant">{k}</dt>
            <dd className="text-right font-title text-title-md text-on-surface">{v}</dd>
          </div>
        ))}
      </dl>
      {plot.notes && <p className="font-body text-body-sm text-on-surface-variant"><span className="font-semibold text-on-surface">{t("dash.notes")}: </span>{plot.notes}</p>}
    </Collapsible>
  );
}

export default function DataLahan({ plotId, onBack, onAddPhoto, onAnalysis, onPhotosChanged, onPlotDeleted }) {
  const { t, num, errorText } = useI18n();
  const [plot, setPlot] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [plotError, setPlotError] = useState(null);
  const [rows, setRows] = useState(null); // null while the first load runs
  const [sensorError, setSensorError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now());

  const loadPlot = useCallback(() => {
    setPlotError(null);
    Promise.all([getPlot(plotId), getPhotos(plotId)]).then(([p, ph]) => { setPlot(p); setPhotos(ph); }).catch(setPlotError);
  }, [plotId]);
  useEffect(loadPlot, [loadPlot]);

  // No IoT hardware yet: the server first brings the simulated readings up to date (the first call fills 48 hours).
  // With SENSOR_SIMULATION=off this adds nothing.
  const loadSensors = useCallback(() => {
    setRefreshing(true);
    simulateReadings(plotId).catch(() => null)
      .then(() => getReadings(plotId))
      .then((r) => { setRows(r); setSensorError(null); setNow(Date.now()); })
      .catch(setSensorError)
      .finally(() => setRefreshing(false));
  }, [plotId]);
  useEffect(() => {
    setRows(null);
    loadSensors();
    const timer = setInterval(loadSensors, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadSensors]);

  if (plotError) {
    return (
      <div>
        <BackHeader title={t("dash.fallbackTitle")} onBack={onBack} backLabel={t("dash.backLabel")} />
        <main className="px-gutter-md lg:px-0 py-gutter-md"><ErrorState message={errorText(plotError)} onRetry={loadPlot} /></main>
      </div>
    );
  }

  const subtitle = plot && [plot.village, plot.area_m2 != null && `${num(plot.area_m2)} m²`, plot.landmark || plot.location_text].filter(Boolean).join(" · ");
  return (
    <div>
      <BackHeader
        title={plot?.name ?? t("common.loading")}
        subtitle={subtitle}
        onBack={onBack}
        backLabel={t("dash.backLabel")}
        right={<HeaderIconButton icon="refresh" label={t("dash.refreshLabel")} spinning={refreshing} disabled={refreshing} onClick={() => { loadSensors(); loadPlot(); }} />}
      />
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24 pt-gutter-md">
        {/* Desktop: readings and chart on the left, photos and plot details on the right. order-N keeps the phone sequence. */}
        <TwoCol
          interleave
          left={
            <>
              <div className="order-1 flex flex-col gap-gutter-md lg:order-none">
                {rows === null && !sensorError ? (
                  <Loading count={3} height="h-24" />
                ) : rows === null ? (
                  <ErrorState message={errorText(sensorError)} onRetry={loadSensors} />
                ) : rows.length === 0 ? (
                  <EmptyState icon="sensors" title={t("dash.empty")} body={t("dash.emptyHint")}>
                    <Button variant="secondary" icon="refresh" onClick={loadSensors} disabled={refreshing}>{refreshing ? t("dash.checking") : t("dash.checkAgain")}</Button>
                  </EmptyState>
                ) : (
                  <>
                    <Sensors rows={rows} now={now} />
                    {sensorError && <ErrorBox>{t("dash.updateFailed", { msg: errorText(sensorError) })}</ErrorBox>}
                  </>
                )}
              </div>
              {plot && rows?.length > 0 && <div className="order-4 lg:order-none"><ChartAndHistory rows={rows} /></div>}
            </>
          }
          right={
            plot ? (
              <>
                <div className="order-2 lg:order-none">
                  <Photos plot={plot} photos={photos} onAddPhoto={onAddPhoto} onDeleted={(id) => { setPhotos((l) => l.filter((p) => p.id !== id)); onPhotosChanged?.(); }} />
                </div>
                <Button className="order-3 mt-gutter-xs lg:order-none lg:mt-0" onClick={onAnalysis}>{t("dash.toAnalysis")}</Button>
                <div className="order-5 lg:order-none"><Details plot={plot} /></div>
                <div className="order-6 flex flex-col lg:order-none">
                  {confirmDelete ? (
                    <DeletePlotPanel plot={plot} onCancel={() => setConfirmDelete(false)} onDeleted={onPlotDeleted} />
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex items-center justify-center gap-gutter-xs self-center py-1 font-label text-label-md text-error hover:underline">
                      <Icon name="delete" className="text-[18px]" />{t("plot.delete")}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <Skeleton className="order-2 h-32 lg:order-none" />
            )
          }
        />
      </main>
    </div>
  );
}
