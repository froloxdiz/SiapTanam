import { useI18n } from "../i18n.jsx";
import { assetUrl } from "../api.js";
import { Chip, DropIcon, ErrorBox, OutlineButton, PlotArt, PrimaryButton, SproutIcon } from "./ui.jsx";

export function plotSubtitle(p) {
  return [p.village, p.landmark || p.location_text].filter(Boolean).join(" · ");
}

function Stat({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="truncate font-mono text-[13px] font-semibold">{value || "-"}</p>
    </div>
  );
}

export default function PlotList({ plots, loading, error, onRegister, onView, onAddPhoto, onRetry }) {
  const { t, has, num } = useI18n();
  const cropLabel = (v) => (v && has(`crop.${v}`) ? t(`crop.${v}`) : v);

  return (
    <div className="px-4 pb-4">
      <p className="flex items-center gap-1 pt-14 text-xs font-semibold text-brand">
        <SproutIcon className="h-4 w-4" /> {t("app.name")} · {t("app.village")}
      </p>
      <h1 className="mt-1 text-[32px] leading-tight">{t("list.title")}</h1>
      <p className="mt-1 text-sm text-muted">{t("list.subtitle")}</p>

      <PrimaryButton onClick={onRegister} className="mt-4 py-3.5">+ {t("list.add")}</PrimaryButton>

      {loading ? (
        <div className="mt-5 space-y-3" aria-busy="true">
          {[0, 1].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-white" />)}
        </div>
      ) : error ? (
        <div className="mt-5 space-y-2 rounded-2xl bg-white p-4 text-center">
          <ErrorBox>{error}</ErrorBox>
          <button onClick={onRetry} className="font-semibold text-brand underline">{t("common.retry")}</button>
        </div>
      ) : plots.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-white p-8 text-center text-sm text-muted">{t("list.empty")}</div>
      ) : (
        <>
          <p className="mb-2 mt-5 text-xs text-muted">{plots.length === 1 ? t("list.countOne") : t("list.count", { n: plots.length })}</p>
          <ul className="space-y-3">
            {plots.map((p) => (
              <li key={p.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
                <div className="relative h-32 bg-surface">
                  {p.photo_url ? <img src={assetUrl(p.photo_url)} alt="" className="h-full w-full object-cover" /> : <PlotArt className="h-full w-full" />}
                  <Chip tone={p.photo_count ? "mint" : "warn"} className="absolute left-3 top-3 shadow-sm">
                    {p.photo_count ? p.photo_count === 1 ? t("list.photosOne") : t("list.photos", { n: p.photo_count }) : t("list.noPhoto")}
                  </Chip>
                </div>
                <div className="p-3.5">
                  <p className="truncate font-display text-xl font-semibold leading-tight">{p.name}</p>
                  <p className="truncate text-xs text-muted">{plotSubtitle(p) || t("list.noDetail")}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Stat label={t("list.area")} value={p.area_m2 != null && `${num(p.area_m2)} m²`} />
                    <Stat label={t("list.prevCrop")} value={cropLabel(p.previous_crop)} />
                    <Stat label={t("list.water")} value={p.water_source && t(`waterShort.${p.water_source}`)} />
                  </div>
                  {p.latest_moisture_pct != null && (
                    <p className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-cream px-2.5 py-1.5 text-xs text-muted">
                      <DropIcon className="h-4 w-4 text-brand" /> {t("metric.soil_moisture_pct")}
                      <span className="ml-auto font-mono font-semibold text-ink">{num(p.latest_moisture_pct, 0)}%</span>
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <PrimaryButton onClick={() => onView(p.id)}>{t("list.viewData")}</PrimaryButton>
                    <OutlineButton onClick={() => onAddPhoto(p.id)}>{t("list.addPhoto")}</OutlineButton>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
