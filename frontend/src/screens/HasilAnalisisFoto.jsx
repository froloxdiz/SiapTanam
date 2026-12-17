import { useEffect, useState } from "react";
import { assetUrl, getLatestSoilAnalysis, getPhotos, getPlot, runSoilAnalysis } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { shared } from "../lib/plotMeta.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { Card, Collapsible, ProgressBar } from "../ui/Card.jsx";
import DeletePhotoPanel from "../ui/DeletePhotoPanel.jsx";
import { Banner, EmptyState, ErrorBox, ErrorState, Loading } from "../ui/Feedback.jsx";
import { TwoCol } from "../ui/Layout.jsx";
import { BackHeader } from "../ui/Headers.jsx";

// Screen 9: result of the soil photo analysis by the trained photo model (4 soil classes).
// The model's class names map to the soil keys of app/scoring.py (MODEL_SOIL_KEYS).
const CLASS_KEYS = { "alluvial soil": "aluvial", "black soil": "tanah_hitam", "clay soil": "liat", "red soil": "tanah_merah" };
const classKey = (name) => CLASS_KEYS[name.toLowerCase()] ?? name;
const CONF_TONE = { tinggi: "secondary", sedang: "surface", rendah: "warning" };

export default function HasilAnalisisFoto({ plotId, onBack, onNext, onAddPhoto, onPhotosChanged }) {
  const { t, has, errorText } = useI18n();
  const [state, setState] = useState({ status: "loading" }); // loading | empty | ready | error
  const [confirming, setConfirming] = useState(false);

  const load = () => {
    setState({ status: "loading" });
    shared(`4a-${plotId}`, async () => {
      try {
        const [plot, photos] = await Promise.all([getPlot(plotId), getPhotos(plotId)]);
        if (photos.length === 0) return { status: "empty", plot };
        let analysis = await getLatestSoilAnalysis(plotId).catch((e) => (e.code === "analysis_not_found" ? null : Promise.reject(e)));
        // Analyse again when there is no result yet or a newer photo was added since the last one.
        if (!analysis || analysis.photo_id !== photos[0].id) analysis = await runSoilAnalysis(plotId);
        return { status: "ready", plot, analysis, photoNo: photos.length };
      } catch (error) {
        return { status: "error", error };
      }
    }).then(setState);
  };
  useEffect(load, [plotId]); // eslint-disable-line react-hooks/exhaustive-deps

  const { status, plot, analysis } = state;
  const label = (prefix, key) => (has(`${prefix}.${key}`) ? t(`${prefix}.${key}`) : key);
  const header = (
    <BackHeader
      title={t("sa.title")}
      subtitle={status === "ready" ? t("sa.subtitle", { plot: plot.name, n: state.photoNo }) : plot?.name}
      onBack={onBack}
      backLabel={t("sa.backLabel")}
    />
  );

  if (status === "loading") {
    return <div>{header}<main className="px-gutter-md lg:px-0 py-gutter-md"><Loading count={2} height="h-32" caption={t("sa.running")} /></main></div>;
  }
  if (status === "error") {
    return <div>{header}<main className="px-gutter-md lg:px-0 py-gutter-md"><ErrorState message={errorText(state.error)} onRetry={load} /></main></div>;
  }
  if (status === "empty") {
    return (
      <div>
        {header}
        <main className="px-gutter-md lg:px-0 py-gutter-md">
          <EmptyState icon="photo_camera" title={t("sa.noPhoto")} body={t("sa.noPhotoBody")}>
            <Button icon="photo_camera" onClick={onAddPhoto}>{t("sa.addPhoto")}</Button>
          </EmptyState>
        </main>
      </div>
    );
  }

  const photo = assetUrl(analysis.photo_url);
  const traits = [["sa.color", label("color", analysis.warna_tanah)], ["sa.texture", label("tex", analysis.tekstur)], ["sa.wet", label("wet", analysis.tampak_lembap)]];
  return (
    <div>
      {header}
      <main className="flex flex-col gap-gutter-md px-gutter-md lg:px-0 pb-24 pt-gutter-md">
        {analysis.is_sample_data && <Banner>{t("sa.banner")}</Banner>}
        {!analysis.is_sample_data && analysis.confidence_label === "rendah" && <ErrorBox>{t("sa.lowConf")}</ErrorBox>}

        <TwoCol
          left={<>
            <article className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
              <div className="grid grid-cols-12 items-center">
                <div className="col-span-5 h-32 bg-soil lg:h-56">
                  {photo && <img src={photo} alt={t("sa.photoAlt", { name: plot.name })} className="h-full w-full object-cover" />}
                </div>
                <div className="col-span-7 flex flex-col gap-gutter-xs p-gutter-md">
                  <span className="font-label text-label-sm text-on-surface-variant">{t("sa.type")}</span>
                  <h2 className="font-display text-headline-lg text-on-surface">{label("soil", analysis.soil_type)}</h2>
                  <Badge size="sm" tone={CONF_TONE[analysis.confidence_label] ?? "secondary"} className="self-start">
                    {t("sa.confBadge", { level: label("conf", analysis.confidence_label) })}
                  </Badge>
                </div>
              </div>
            </article>

            <Card className="flex flex-col gap-gutter-md">
              <h2 className="font-sans text-headline-sm text-on-surface">{t("sa.traits")}</h2>
              <dl className="flex flex-col divide-y divide-outline-variant">
                {traits.map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-gutter-sm py-2.5">
                    <dt className="font-body text-body-md text-on-surface-variant">{t(k)}</dt>
                    <dd className="text-right font-title text-title-md text-on-surface">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </>}
          right={<>
            <section className="flex flex-col gap-gutter-xs rounded-xl border border-outline-variant bg-surface-container-low p-gutter-md">
              <h2 className="font-title text-title-md text-on-surface">{t("sa.whyTitle")}</h2>
              <p className="font-body text-body-sm text-on-surface-variant text-pretty">{t("sa.whyBody")}</p>
            </section>

            <Button onClick={onNext}>{t("sa.next")}</Button>

            {analysis.probabilities && (
              <Collapsible icon="science" title={t("sa.others")} subtitle={t("sa.othersHint")}>
                <ul className="flex flex-col gap-gutter-sm">
                  {Object.entries(analysis.probabilities).sort((a, b) => b[1] - a[1]).map(([name, p]) => (
                    <li key={name} className="flex flex-col gap-1">
                      <div className="flex justify-between font-body text-body-sm">
                        <span className="text-on-surface">{label("soil", classKey(name))}</span>
                        <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">{Math.round(p * 100)}%</span>
                      </div>
                      <ProgressBar percent={p * 100} label={label("soil", classKey(name))} />
                    </li>
                  ))}
                </ul>
                {analysis.model_name && <p className="font-body text-body-sm text-on-surface-variant">{t("sa.modelNote", { model: analysis.model_name })}</p>}
              </Collapsible>
            )}

            {confirming ? (
              <DeletePhotoPanel plotId={plotId} photoId={analysis.photo_id} onCancel={() => setConfirming(false)} onDeleted={() => { setConfirming(false); onPhotosChanged?.(); load(); }} />
            ) : analysis.photo_id && (
              <button type="button" onClick={() => setConfirming(true)} className="self-center py-1 font-label text-label-md text-error hover:underline">{t("photo.delete")}</button>
            )}
          </>}
        />
      </main>
    </div>
  );
}
