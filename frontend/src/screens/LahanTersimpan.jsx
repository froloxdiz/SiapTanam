import { useEffect, useState } from "react";
import { getPlot } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { cropLabel, plotPlace } from "../lib/plotMeta.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { StatStrip } from "../ui/Card.jsx";
import { ErrorState, Skeleton } from "../ui/Feedback.jsx";
import Icon from "../ui/Icon.jsx";

// Centred confirmation used by screen 3 (plot saved) and step 6 of the photo flow (photo saved).
export function Confirmation({ title, body, children, actions }) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col justify-center px-gutter-md py-gutter-xl">
      <main className="mx-auto flex w-full max-w-sm flex-col lg:max-w-md items-center gap-gutter-lg text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary-container text-primary">
          <Icon name="check_circle" filled className="text-[36px]" />
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-display text-display-md-mobile text-on-surface lg:text-display-md">{title}</h1>
          <p className="font-body text-body-md text-on-surface-variant text-pretty">{body}</p>
        </div>
        {children}
        <div className="flex w-full flex-col gap-gutter-sm">{actions}</div>
      </main>
    </div>
  );
}

// Screen 3: Lahan sudah tersimpan.
export default function LahanTersimpan({ plotId, onAddPhoto, onViewData, onBack }) {
  const { t, has, num, errorText } = useI18n();
  const [plot, setPlot] = useState(null);
  const [error, setError] = useState(null);
  const load = () => { setError(null); getPlot(plotId).then(setPlot).catch(setError); };
  useEffect(load, [plotId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Confirmation
      title={t("saved.title")}
      body={t("saved.body")}
      actions={
        <>
          <Button icon="photo_camera" onClick={onAddPhoto}>{t("saved.addPhoto")}</Button>
          <Button variant="secondary" onClick={onViewData}>{t("saved.viewData")}</Button>
          <Button variant="ghost" size="md" onClick={onBack}>{t("saved.back")}</Button>
        </>
      }
    >
      {error ? (
        <div className="w-full text-left"><ErrorState message={errorText(error)} onRetry={load} /></div>
      ) : !plot ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="flex w-full flex-col gap-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md text-left shadow-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="min-w-0">
              <p className="truncate font-sans text-headline-sm text-on-surface">{plot.name}</p>
              <p className="truncate font-body text-body-sm text-on-surface-variant">{plotPlace(plot) || t("list.noDetail")}</p>
            </div>
            <Badge size="sm">{t("saved.badge")}</Badge>
          </div>
          <StatStrip
            items={[
              { label: t("list.area"), value: plot.area_m2 != null ? `${num(plot.area_m2)} m²` : null, mono: true },
              { label: t("list.prevCrop"), value: cropLabel(plot.previous_crop, t, has) },
              { label: t("list.water"), value: plot.water_source ? t(`waterShort.${plot.water_source}`) : null },
            ]}
          />
        </div>
      )}
    </Confirmation>
  );
}
