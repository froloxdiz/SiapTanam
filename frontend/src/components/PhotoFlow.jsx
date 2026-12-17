import { useEffect, useRef, useState } from "react";
import { addPhoto, assetUrl } from "../api.js";
import { MAX_PHOTO_MB, useI18n } from "../i18n.jsx";
import { BulbIcon, CameraIcon, CheckIcon, ErrorBox, OutlineButton, PrimaryButton, ProgressBar, ScreenHeader } from "./ui.jsx";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Three steps from the prototype: choose (2a), check (2b), saved (2c).
export default function PhotoFlow({ plot, onDone, onViewData, onBackToPlots, onRegister }) {
  const { t, num, dateLong, timeOnly, errorText } = useI18n();
  const [step, setStep] = useState("pick");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(null);
  const [savedNo, setSavedNo] = useState(1); // this photo's number, fixed at upload time (the plot's count changes after refresh)
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);

  useEffect(() => {
    // A different plot (for example from the bottom bar) starts the flow again.
    setStep("pick"); setFile(null); setSaved(null); setError("");
  }, [plot?.id]);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!plot) {
    return (
      <div>
        <ScreenHeader title={t("photo.title")} />
        <div className="space-y-3 px-4">
          <div className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-muted">{t("photo.noPlot")}</div>
          <PrimaryButton onClick={onRegister}>{t("photo.registerFirst")}</PrimaryButton>
        </div>
      </div>
    );
  }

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
      setSavedNo((plot.photo_count ?? 0) + 1);
      setStep("done");
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const hiddenInputs = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={choose} data-testid="camera-input" />
      <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} data-testid="gallery-input" />
    </>
  );

  if (step === "check") {
    return (
      <div>
        <ScreenHeader title={t("photo.checkTitle")} subtitle={t("photo.forPlot", { name: plot.name })} onBack={() => { setStep("pick"); setError(""); }} />
        <div className="space-y-3 px-4">
          <div className="relative overflow-hidden rounded-xl bg-soil">
            <img src={preview} alt={t("photo.preview")} className="h-64 w-full object-cover" />
            <span className="absolute bottom-2 left-2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium">{t("photo.preview")}</span>
          </div>
          <div className="rounded-xl bg-white p-3 text-xs shadow-sm">
            <p className="mb-1 text-sm font-bold">{t("photo.clear")}</p>
            <ul className="list-disc space-y-0.5 pl-4 text-muted">
              <li>{t("photo.check1")}</li><li>{t("photo.check2")}</li><li>{t("photo.check3")}</li>
            </ul>
          </div>
          {busy && (
            <div aria-live="polite" className="space-y-1">
              <ProgressBar percent={progress} />
              <p className="text-xs text-muted">{t("photo.sending", { n: progress })}</p>
            </div>
          )}
          {error && <ErrorBox>{error}</ErrorBox>}
          <PrimaryButton onClick={send} disabled={busy}><CheckIcon className="h-4 w-4" /> {busy ? t("photo.sending", { n: progress }) : t("photo.send")}</PrimaryButton>
          <OutlineButton onClick={() => { setFile(null); setStep("pick"); setError(""); }} disabled={busy}>{t("photo.retake")}</OutlineButton>
        </div>
      </div>
    );
  }

  if (step === "done") {
    return (
      <div className="px-4 pb-6 pt-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand"><CheckIcon className="h-7 w-7" /></div>
        <h1 className="mt-3 text-xl font-bold">{t("photo.doneTitle")}</h1>
        <p className="mt-1 text-sm text-muted">{t("photo.doneSub", { name: plot.name })}</p>
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-white p-2 text-left shadow-sm">
          {saved && <img src={assetUrl(saved.url)} alt="" className="h-12 w-12 rounded-lg object-cover" />}
          <div className="text-xs">
            <p className="font-semibold">{t("photo.nth", { n: num(savedNo) })}</p>
            {saved && <p className="text-muted">{dateLong(saved.created_at)} · {timeOnly(saved.created_at)} WIB</p>}
          </div>
        </div>
        <div className="mt-5 space-y-2">
          <PrimaryButton onClick={onViewData}>{t("photo.viewData")}</PrimaryButton>
          <OutlineButton onClick={() => { setFile(null); setSaved(null); setStep("pick"); }}>{t("photo.another")}</OutlineButton>
          <button type="button" onClick={onBackToPlots} className="pt-2 text-xs text-muted underline">{t("photo.backToPlots")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-4.5rem)] flex-col">
      <ScreenHeader title={t("photo.title")} subtitle={t("photo.forPlot", { name: plot.name })} />
      <div className="flex-1 space-y-3 px-4">
        <div className="rounded-xl bg-white p-3 shadow-sm">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-bold"><BulbIcon className="h-4 w-4 text-brand" /> {t("photo.tipsTitle")}</p>
          <ul className="space-y-1.5 text-xs text-muted">
            {["photo.tip1", "photo.tip2", "photo.tip3", "photo.tip4"].map((k) => <li key={k} className="flex gap-2"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />{t(k)}</li>)}
          </ul>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
      </div>
      <div className="space-y-2 px-4 pb-4 pt-6">
        {hiddenInputs}
        <PrimaryButton onClick={() => cameraRef.current?.click()}><CameraIcon className="h-4 w-4" /> {t("photo.camera")}</PrimaryButton>
        <OutlineButton onClick={() => galleryRef.current?.click()}>{t("photo.gallery")}</OutlineButton>
      </div>
    </div>
  );
}
