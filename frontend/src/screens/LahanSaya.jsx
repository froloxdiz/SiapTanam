import { assetUrl } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { cropLabel, plotPlace } from "../lib/plotMeta.js";
import { plotStandIn } from "../lib/photos.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { StatStrip } from "../ui/Card.jsx";
import { EmptyState, ErrorState, Loading } from "../ui/Feedback.jsx";
import { AppHeader } from "../ui/Headers.jsx";

// Screen 1: Lahan Saya, the list of registered plots.
export function PlotCard({ plot, index, onView, onAddPhoto }) {
  const { t, has, num } = useI18n();
  const photo = assetUrl(plot.photo_url);
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
      <div className="relative h-36 bg-surface-container-low">
        <img
          src={photo ?? plotStandIn(index)}
          alt={photo ? t("list.photoAlt", { name: plot.name }) : t("list.standInAlt", { name: plot.name })}
          className="h-full w-full object-cover"
        />
        {plot.photo_count ? (
          <Badge tone="white" className="absolute right-3 top-3 shadow-sm">
            {plot.photo_count === 1 ? t("list.photosOne") : t("list.photos", { n: plot.photo_count })}
          </Badge>
        ) : (
          <Badge tone="warning" className="absolute right-3 top-3 shadow-sm">{t("list.noPhoto")}</Badge>
        )}
      </div>
      <div className="flex flex-col gap-gutter-md p-gutter-md">
        <header className="flex items-start justify-between gap-gutter-sm">
          <div className="min-w-0">
            <h2 className="truncate font-sans text-headline-sm text-on-surface">{plot.name}</h2>
            <p className="truncate font-body text-body-sm text-on-surface-variant">{plotPlace(plot) || t("list.noDetail")}</p>
          </div>
          {plot.latest_moisture_pct != null && (
            <Badge mono className="px-2.5">{t("list.moist", { n: num(plot.latest_moisture_pct) })}</Badge>
          )}
        </header>
        <StatStrip
          items={[
            { label: t("list.area"), value: plot.area_m2 != null ? `${num(plot.area_m2)} m²` : null, mono: true },
            { label: t("list.prevCrop"), value: cropLabel(plot.previous_crop, t, has) },
            { label: t("list.water"), value: plot.water_source ? t(`waterShort.${plot.water_source}`) : null },
          ]}
        />
        <footer className="grid grid-cols-2 gap-gutter-sm">
          <Button size="md" onClick={() => onView(plot.id)}>{t("list.viewData")}</Button>
          <Button size="md" variant="secondary" onClick={() => onAddPhoto(plot.id)}>{t("list.addPhoto")}</Button>
        </footer>
      </div>
    </article>
  );
}

export default function LahanSaya({ plots, loading, error, onRegister, onView, onAddPhoto, onRetry, onHome }) {
  const { t } = useI18n();
  return (
    <div>
      <AppHeader brand onHome={onHome} kicker={`${t("app.name")} · ${t("app.village")}`} title={t("list.title")} count={loading || error ? null : t("list.plots", { n: plots.length })} />
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24">
        <div className="flex flex-col gap-gutter-md lg:flex-row lg:items-center lg:justify-between">
          <p className="font-body text-body-md text-on-surface-variant text-pretty">{t("list.subtitle")}</p>
          <Button icon="add" onClick={onRegister} className="lg:w-auto lg:shrink-0">{t("list.add")}</Button>
        </div>
        {loading ? (
          <Loading count={2} height="h-80" />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : plots.length === 0 ? (
          <EmptyState icon="yard" body={t("list.empty")} />
        ) : (
          <div className="grid grid-cols-1 gap-gutter-md lg:grid-cols-3">
            {plots.map((p, i) => <PlotCard key={p.id} plot={p} index={i} onView={onView} onAddPhoto={onAddPhoto} />)}
          </div>
        )}
      </main>
    </div>
  );
}
