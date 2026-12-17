import { useEffect, useRef, useState } from "react";
import { createPlot } from "../api.js";
import { MAX_PHOTO_MB, useI18n } from "../i18n.jsx";
import { CheckIcon, ErrorBox, PinIcon, PrimaryButton, OutlineButton, ProgressBar, ScreenHeader } from "./ui.jsx";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const CROPS = ["kubis", "tomat", "cabai", "wortel", "kentang", "sawi", "lainnya", "belum_pernah"];
const WATER = ["irigasi", "mata_air", "sumur", "hujan"];
const UNITS = { m2: { label: "m²", toM2: 1 }, tumbak: { label: "tumbak", toM2: 14 }, hektar: { label: "hektar", toM2: 10000 } };

const input = "mt-1 w-full rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

function Step({ n, title, hint, children }) {
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-bold">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] text-white">{n}</span>
        {title}
      </h2>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {children}
    </section>
  );
}

function Chip({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium ${active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink"}`}
    >
      {children}
    </button>
  );
}

const empty = { name: "", village: "", landmark: "", latitude: "", longitude: "", area: "", unit: "m2", elevation: "", crop: "", otherCrop: "", water_source: "", notes: "" };

export default function PlotForm({ onCreated, onCancel }) {
  const { t, num, errorText } = useI18n();
  const [f, setF] = useState(empty);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [serverError, setServerError] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // Error messages are produced from error CODES at render time, so switching language updates them.
  function validate(v, file) {
    const e = {};
    if (!v.name.trim()) e.name = "form.nameRequired";
    if (v.area !== "" && !(Number(v.area) > 0)) e.area = "form.areaInvalid";
    if (v.elevation !== "" && !(/^\d+$/.test(v.elevation.trim()) && Number(v.elevation) <= 5000)) e.elevation = "form.elevInvalid";
    if (file) {
      if (!TYPES.includes(file.type)) e.photo = "err.photo_type";
      else if (file.size > MAX_PHOTO_MB * 1024 * 1024) e.photo = "err.photo_too_large";
    }
    return e;
  }
  const update = (patch) => {
    const next = { ...f, ...patch };
    setF(next);
    if (touched) setErrors(validate(next, photo));
  };
  const msg = (key) => (key ? t(key, { mb: MAX_PHOTO_MB }) : null);

  const areaM2 = f.area !== "" && Number(f.area) > 0 ? Number(f.area) * UNITS[f.unit].toM2 : null;

  const useLocation = () => {
    setServerError("");
    if (!navigator.geolocation) return setServerError(t("form.locationUnsupported"));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        update({ latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) });
      },
      () => {
        setLocating(false);
        setServerError(t("form.locationFailed"));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const pickPhoto = (e) => {
    const file = e.target.files?.[0] ?? null;
    setPhoto(file);
    if (touched) setErrors(validate(f, file));
  };
  const removePhoto = () => {
    setPhoto(null);
    if (fileRef.current) fileRef.current.value = "";
    if (touched) setErrors(validate(f, null));
  };

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setServerError("");
    const v = validate(f, photo);
    setErrors(v);
    if (Object.keys(v).length) return;

    const crop = f.crop === "lainnya" ? f.otherCrop.trim() || "lainnya" : f.crop;
    setBusy(true);
    setProgress(0);
    try {
      const plot = await createPlot(
        {
          name: f.name.trim(), village: f.village.trim(), landmark: f.landmark.trim(),
          latitude: f.latitude, longitude: f.longitude,
          area_m2: areaM2 != null ? String(Math.round(areaM2 * 100) / 100) : "",
          elevation_mdpl: f.elevation.trim(),
          previous_crop: crop, water_source: f.water_source, notes: f.notes.trim(),
        },
        photo,
        setProgress
      );
      onCreated(plot);
    } catch (err) {
      setServerError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="pb-6">
      <ScreenHeader title={t("form.title")} onBack={onCancel} />
      <div className="space-y-5 px-4">
        <p className="text-xs text-muted">{t("form.intro")}</p>

        <label className="block">
          <span className="text-sm font-bold">{t("form.name")}</span>
          <input className={input} value={f.name} onChange={(e) => update({ name: e.target.value })} placeholder={t("form.namePh")} maxLength={120} aria-invalid={!!errors.name} />
          {errors.name && <span role="alert" className="mt-1 block text-sm text-danger">{msg(errors.name)}</span>}
        </label>

        <Step n={1} title={t("form.s1")}>
          <OutlineButton onClick={useLocation} disabled={locating}>
            <PinIcon className="h-4 w-4" /> {locating ? t("form.locating") : t("form.useLocation")}
          </OutlineButton>
          {f.latitude ? (
            <p className="flex items-center gap-1 text-xs font-medium text-brand">
              <CheckIcon className="h-4 w-4" /> {t("form.locationSaved", { lat: f.latitude, lng: f.longitude })}
            </p>
          ) : (
            <p className="text-xs text-muted">{t("form.locationHint")}</p>
          )}
          <label className="block">
            <span className="text-xs font-semibold">{t("form.village")}</span>
            <input className={input} value={f.village} onChange={(e) => update({ village: e.target.value })} placeholder={t("form.villagePh")} maxLength={120} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">{t("form.landmark")} <span className="font-normal text-muted">({t("common.optional")})</span></span>
            <input className={input} value={f.landmark} onChange={(e) => update({ landmark: e.target.value })} placeholder={t("form.landmarkPh")} maxLength={200} />
          </label>
        </Step>

        <Step n={2} title={t("form.s2")}>
          <input className={input} inputMode="decimal" value={f.area} onChange={(e) => update({ area: e.target.value })} placeholder={t("form.areaPh")} aria-label={t("form.s2")} aria-invalid={!!errors.area} />
          <div className="flex gap-2">
            {Object.entries(UNITS).map(([k, u]) => <Chip key={k} active={f.unit === k} onClick={() => update({ unit: k })}>{u.label}</Chip>)}
          </div>
          {errors.area && <span role="alert" className="block text-sm text-danger">{msg(errors.area)}</span>}
          <p className="text-xs text-muted">{areaM2 != null && f.unit !== "m2" ? `${t("form.areaEquals", { n: num(areaM2, 0) })}. ` : ""}{t("form.areaHint")}</p>
          <label className="block pt-1">
            <span className="text-xs font-semibold">{t("form.elev")} <span className="font-normal text-muted">({t("common.optional")})</span></span>
            <input className={input} inputMode="numeric" value={f.elevation} onChange={(e) => update({ elevation: e.target.value })} placeholder={t("form.elevPh")} aria-invalid={!!errors.elevation} />
            {errors.elevation && <span role="alert" className="mt-1 block text-sm text-danger">{msg(errors.elevation)}</span>}
            <span className="mt-1 block text-xs text-muted">{t("form.elevHint")}</span>
          </label>
        </Step>

        <Step n={3} title={t("form.s3")} hint={t("form.s3Hint")}>
          <div className="flex flex-wrap gap-2">
            {CROPS.map((c) => <Chip key={c} active={f.crop === c} onClick={() => update({ crop: f.crop === c ? "" : c })}>{t(`crop.${c}`)}</Chip>)}
          </div>
          {f.crop === "lainnya" && (
            <input className={input} value={f.otherCrop} onChange={(e) => update({ otherCrop: e.target.value })} placeholder={t("form.otherCrop")} maxLength={80} aria-label={t("form.otherCrop")} />
          )}
        </Step>

        <Step n={4} title={t("form.s4")} hint={t("form.s4Hint")}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("form.s4")}>
            {WATER.map((w) => (
              <label key={w} className={`cursor-pointer rounded-xl border px-3 py-3 text-center text-xs font-medium ${f.water_source === w ? "border-brand bg-brand-soft text-brand-dark" : "border-line bg-white"}`}>
                <input type="radio" name="water" className="sr-only" checked={f.water_source === w} onChange={() => update({ water_source: w })} />
                {t(`water.${w}`)}
              </label>
            ))}
          </div>
        </Step>

        <Step n={5} title={<>{t("form.s5")} <span className="font-normal text-muted">({t("common.optional")})</span></>} hint={t("form.s5Hint")}>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPhoto} className="sr-only" id="plot-photo" />
          {preview ? (
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <img src={preview} alt={t("form.photoPreview")} className="h-52 w-full object-cover" />
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="truncate text-muted">{photo.name} ({(photo.size / 1024 / 1024).toFixed(2)} MB)</span>
                <button type="button" onClick={removePhoto} className="font-semibold text-danger">{t("common.remove")}</button>
              </div>
            </div>
          ) : (
            <label htmlFor="plot-photo" className="flex h-28 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-white text-xs text-muted">
              <span className="text-sm font-semibold text-brand">{t("form.pickPhoto")}</span>
              <span>{t("form.photoRules", { mb: MAX_PHOTO_MB })}</span>
            </label>
          )}
          {errors.photo && <span role="alert" className="block text-sm text-danger">{msg(errors.photo)}</span>}
        </Step>

        <label className="block">
          <span className="text-sm font-bold">{t("form.notes")} <span className="font-normal text-muted">({t("common.optional")})</span></span>
          <textarea className={input} rows={3} value={f.notes} onChange={(e) => update({ notes: e.target.value })} placeholder={t("form.notesPh")} maxLength={2000} />
        </label>

        {busy && (
          <div aria-live="polite" className="space-y-1">
            <ProgressBar percent={photo ? progress : 100} />
            <p className="text-xs text-muted">{photo ? t("form.uploading", { n: progress }) : t("form.saving")}</p>
          </div>
        )}
        {serverError && <ErrorBox>{serverError}</ErrorBox>}

        <button type="submit" disabled={busy} className="w-full rounded-xl bg-brand py-3.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? t("form.saving") : t("form.save")}
        </button>
      </div>
    </form>
  );
}
