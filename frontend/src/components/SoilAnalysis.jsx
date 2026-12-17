import { useEffect, useState } from "react";
import { assetUrl, getLatestSoilAnalysis, getPhotos, getPlot, runSoilAnalysis } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { plotMeta, shared } from "./plotMeta.js";
import { DeletePhotoPanel } from "./DeletePhoto.jsx";
import { Banner, ErrorBox, OutlineButton, PrimaryButton, ProgressBar, ScreenHeader } from "./ui.jsx";

// Screen 4a: result of the soil photo analysis, made by the trained photo model (4 soil classes).
// "Alluvial soil" -> "aluvial": the same class names the server maps in app/scoring.py (MODEL_SOIL_KEYS).
const CLASS_KEYS = { "alluvial soil": "aluvial", "black soil": "tanah_hitam", "clay soil": "liat", "red soil": "tanah_merah" };
const classKey = (name) => CLASS_KEYS[name.toLowerCase()] ?? name;

export default function SoilAnalysis({ plotId, onBack, onNext, onAddPhoto, onPhotosChanged }) {
  const { t, has, num, errorText } = useI18n();
  const [state, setState] = useState({ status: "loading" }); // loading | empty | ready | error
  const [confirming, setConfirming] = useState(false); // delete confirmation is open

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

  if (status === "loading") {
    return (
      <div aria-busy="true">
        <ScreenHeader title={t("sa.title")} onBack={onBack} />
        <div className="space-y-3 px-4"><div className="h-28 animate-pulse rounded-2xl bg-white" /><p className="text-center text-xs text-muted">{t("sa.running")}</p></div>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div>
        <ScreenHeader title={t("sa.title")} onBack={onBack} />
        <div className="space-y-3 px-4"><ErrorBox>{errorText(state.error)}</ErrorBox><OutlineButton onClick={load}>{t("common.retry")}</OutlineButton></div>
      </div>
    );
  }
  if (status === "empty") {
    return (
      <div>
        <ScreenHeader title={t("sa.title")} subtitle={plotMeta(plot, num, t)} onBack={onBack} />
        <div className="px-4">
          <div className="space-y-2 rounded-2xl border border-dashed border-line bg-white p-5 text-center">
            <p className="font-bold">{t("sa.noPhoto")}</p>
            <p className="text-sm text-muted">{t("sa.noPhotoBody")}</p>
            <PrimaryButton onClick={onAddPhoto}>{t("sa.addPhoto")}</PrimaryButton>
          </div>
        </div>
      </div>
    );
  }

  const photo = assetUrl(analysis.photo_url);
  return (
    <div className="pb-6">
      <ScreenHeader title={t("sa.title")} subtitle={t("sa.subtitle", { plot: plot.name, n: state.photoNo })} onBack={onBack} />
      <div className="space-y-4 px-4">
        {analysis.is_sample_data && <Banner>{t("sa.banner")}</Banner>}
        {!analysis.is_sample_data && analysis.confidence_label === "rendah" && <ErrorBox>{t("sa.lowConf")}</ErrorBox>}

        <div className="flex gap-3 rounded-2xl bg-white p-3 border border-line shadow-sm">
          {photo ? (
            <img src={photo} alt={t("sa.photoAlt", { name: plot.name })} className="h-28 w-28 shrink-0 rounded-xl bg-soil object-cover" />
          ) : (
            <div className="h-28 w-28 shrink-0 rounded-xl bg-soil" />
          )}
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <p className="text-[11px] text-muted">{t("sa.type")}</p>
            <p className="text-2xl font-bold leading-tight">{label("soil", analysis.soil_type)}</p>
            <p className="mt-2 text-xs">{t("sa.confidence")}: <b>{label("conf", analysis.confidence_label)}</b></p>
            <div className="mt-1"><ProgressBar percent={Math.round(analysis.confidence_score * 100)} /></div>
          </div>
        </div>

        <section>
          <h2 className="mb-2 text-sm font-bold">{t("sa.traits")}</h2>
          <dl className="divide-y divide-line overflow-hidden rounded-2xl bg-white border border-line shadow-sm">
            {[["sa.color", label("color", analysis.warna_tanah)], ["sa.texture", label("tex", analysis.tekstur)], ["sa.wet", label("wet", analysis.tampak_lembap)]].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 px-3 py-3 text-sm">
                <dt className="text-muted">{t(k)}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {analysis.probabilities && (
          <section>
            <h2 className="mb-2 text-sm font-bold">{t("sa.others")}</h2>
            <ul className="space-y-2 rounded-2xl bg-white p-3 border border-line shadow-sm">
              {Object.entries(analysis.probabilities).sort((a, b) => b[1] - a[1]).map(([name, p]) => (
                <li key={name} className="text-xs">
                  <div className="mb-0.5 flex justify-between"><span>{label("soil", classKey(name))}</span><span className="font-semibold">{Math.round(p * 100)}%</span></div>
                  <ProgressBar percent={Math.round(p * 100)} />
                </li>
              ))}
            </ul>
            {analysis.model_name && <p className="mt-1 text-[11px] text-muted">{t("sa.modelNote", { model: analysis.model_name })}</p>}
          </section>
        )}

        <div className="rounded-2xl bg-brand-soft p-3 text-xs">
          <p className="font-bold text-brand-dark">{t("sa.whyTitle")}</p>
          <p className="mt-1 text-ink">{t("sa.whyBody")}</p>
        </div>

        <PrimaryButton onClick={onNext}>{t("sa.next")}</PrimaryButton>
        {confirming ? (
          <DeletePhotoPanel plotId={plotId} photoId={analysis.photo_id} onCancel={() => setConfirming(false)} onDeleted={() => { setConfirming(false); onPhotosChanged?.(); load(); }} />
        ) : analysis.photo_id && (
          <button type="button" onClick={() => setConfirming(true)} className="block w-full py-1 text-center text-xs font-semibold text-danger underline">{t("photo.delete")}</button>
        )}
      </div>
    </div>
  );
}
