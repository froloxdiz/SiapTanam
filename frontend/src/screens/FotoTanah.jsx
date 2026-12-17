import { useEffect, useRef, useState } from "react";
import { addPhoto, assetUrl } from "../api.js";
import { MAX_PHOTO_MB, useI18n } from "../i18n.jsx";
import { PHOTOS } from "../lib/photos.js";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { Card, ProgressBar } from "../ui/Card.jsx";
import { EmptyState, ErrorBox } from "../ui/Feedback.jsx";
import { TwoCol } from "../ui/Layout.jsx";
import { BackHeader } from "../ui/Headers.jsx";
import Icon from "../ui/Icon.jsx";
import { Confirmation } from "./LahanTersimpan.jsx";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const TIPS = [["wb_sunny", "photo.tip1"], ["grass", "photo.tip2"], ["straighten", "photo.tip3"], ["center_focus_strong", "photo.tip4"]];

// Screens 4 (Foto tanah), 5 (Periksa foto) and 6 (Foto tersimpan) as one step machine: pick -> check -> done.
// Screens 5 and 6 are not in the Stitch files; they follow the same style as 4 and 3.
export default function FotoTanah({ plot, onDone, onBack, onViewData, onRegister }) {
  const { t, num, dateLong, timeOnly, errorText } = useI18n();
  const [step, setStep] = useState("pick");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(null);
  const [savedNo, setSavedNo] = useState(1); // fixed at upload time; the plot's count changes after the refresh
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);

  useEffect(() => { setStep("pick"); setFile(null); setSaved(null); setError(""); }, [plot?.id]);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!plot) {
    return (
      <div>
        <BackHeader title={t("photo.title")} onBack={onBack} backLabel={t("saved.back")} />
        <main className="px-gutter-md lg:px-0 py-gutter-md">
          <EmptyState icon="photo_camera" body={t("photo.noPlot")}>
            <Button icon="add" onClick={onRegister}>{t("photo.registerFirst")}</Button>
          </EmptyState>
        </main>
      </div>
    );
  }

  const nextNo = (plot.photo_count ?? 0) + 1;

  const choose = (e) => {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    setError("");
    if (!TYPES.includes(chosen.type)) return setError(t("err.photo_type"));
    if (chosen.size > MAX_PHOTO_MB * 1024 * 1024) return setError(t("err.photo_too_large", { mb: MAX_PHOTO_MB }));
    setFile(chosen);
    setStep("check");
  };

  const send = async () => {
    setBusy(true); setError(""); setProgress(0);
    try {
      const photo = await addPhoto(plot.id, file, setProgress);
      setSaved(photo);
      setSavedNo(nextNo);
      setStep("done");
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const again = () => { setFile(null); setSaved(null); setError(""); setStep("pick"); };

  if (step === "done") {
    return (
      <Confirmation
        title={t("photo.doneTitle")}
        body={t("photo.doneSub", { name: plot.name })}
        actions={
          <>
            <Button onClick={onViewData}>{t("photo.viewData")}</Button>
            <Button variant="secondary" icon="photo_camera" onClick={again}>{t("photo.another")}</Button>
            <Button variant="ghost" size="md" onClick={onBack}>{t("photo.backToPlots")}</Button>
          </>
        }
      >
        <div className="flex w-full items-center gap-gutter-md rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-sm text-left shadow-sm">
          {saved && <img src={assetUrl(saved.url)} alt={t("photo.nth", { n: num(savedNo) })} className="h-14 w-14 shrink-0 rounded-md border border-outline-variant object-cover" />}
          <div className="min-w-0">
            <p className="font-title text-title-md text-on-surface">{t("photo.nth", { n: num(savedNo) })}</p>
            {saved && <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{t("photo.savedAt", { date: dateLong(saved.created_at), time: timeOnly(saved.created_at) })}</p>}
          </div>
        </div>
      </Confirmation>
    );
  }

  if (step === "check") {
    return (
      <div>
        <BackHeader
          title={t("photo.checkTitle")}
          subtitle={t("photo.forPlot", { name: plot.name })}
          onBack={() => { setStep("pick"); setError(""); }}
          right={<Badge>{t("photo.nthBadge", { n: num(nextNo) })}</Badge>}
        />
        <main className="flex flex-col gap-gutter-lg px-gutter-md lg:px-0 pb-24 pt-gutter-md">
          <TwoCol
            wide
            left={
              <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low">
                <img src={preview} alt={t("photo.preview")} className="h-72 w-full bg-soil object-cover lg:h-[28rem]" />
                <div className="flex items-center justify-between gap-gutter-sm border-t border-outline-variant bg-surface-container-lowest p-gutter-md">
                  <span className="truncate font-mono text-mono-sm text-on-surface-variant">{file?.name}</span>
                  <Badge size="sm">{t("photo.preview")}</Badge>
                </div>
              </div>
            }
            right={<>
              <Card className="flex flex-col gap-gutter-md">
                <h2 className="font-sans text-headline-sm text-on-surface">{t("photo.clear")}</h2>
                <ul className="flex flex-col gap-gutter-sm">
                  {["photo.check1", "photo.check2", "photo.check3"].map((k) => (
                    <li key={k} className="flex items-start gap-gutter-sm">
                      <Icon name="check" className="mt-0.5 text-[20px] text-primary" />
                      <span className="font-body text-body-md text-on-surface-variant">{t(k)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
              {busy && (
                <div aria-live="polite" className="flex flex-col gap-gutter-xs">
                  <ProgressBar percent={progress} label={t("photo.sending", { n: progress })} />
                  <p className="font-body text-body-sm text-on-surface-variant">{t("photo.sending", { n: progress })}</p>
                </div>
              )}
              {error && <ErrorBox>{error}</ErrorBox>}
              <div className="flex flex-col gap-gutter-sm">
                <Button icon="check" onClick={send} disabled={busy}>{busy ? t("photo.sending", { n: progress }) : t("photo.send")}</Button>
                <Button variant="secondary" icon="photo_camera" onClick={again} disabled={busy}>{t("photo.retake")}</Button>
              </div>
            </>}
          />
        </main>
      </div>
    );
  }

  return (
    <div>
      <BackHeader
        title={t("photo.title")}
        subtitle={t("photo.forPlot", { name: plot.name })}
        onBack={onBack}
        backLabel={t("saved.back")}
        right={<Badge>{t("photo.nthBadge", { n: num(nextNo) })}</Badge>}
      />
      <main className="flex flex-col gap-gutter-lg px-gutter-md lg:px-0 pb-24 pt-gutter-md">
        <TwoCol
          wide
          left={
            <div className="relative overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low">
              <img src={PHOTOS.soilCloseup} alt={t("photo.exampleAlt")} className="h-48 w-full object-cover lg:h-[28rem]" />
              <div className="flex items-center justify-between gap-gutter-sm border-t border-outline-variant bg-surface-container-lowest p-gutter-md">
                <span className="font-title text-title-md text-on-surface">{t("photo.example")}</span>
                <Badge size="sm">{t("photo.distance")}</Badge>
              </div>
            </div>
          }
          right={<>
            <Card className="flex flex-col gap-gutter-md">
              <h2 className="font-sans text-headline-sm text-on-surface">{t("photo.tipsTitle")}</h2>
              <ul className="flex flex-col gap-gutter-sm">
                {TIPS.map(([icon, k]) => (
                  <li key={k} className="flex items-start gap-gutter-sm">
                    <Icon name={icon} className="mt-0.5 text-[20px] text-primary" />
                    <span className="font-body text-body-md text-on-surface-variant">{t(k)}</span>
                  </li>
                ))}
              </ul>
            </Card>

            {error && <ErrorBox>{error}</ErrorBox>}
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={choose} data-testid="camera-input" />
            <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} data-testid="gallery-input" />
            <div className="flex flex-col gap-gutter-sm">
              <Button icon="photo_camera" onClick={() => cameraRef.current?.click()}>{t("photo.camera")}</Button>
              <Button variant="secondary" icon="photo_library" onClick={() => galleryRef.current?.click()}>{t("photo.gallery")}</Button>
            </div>
          </>}
        />
      </main>
    </div>
  );
}
