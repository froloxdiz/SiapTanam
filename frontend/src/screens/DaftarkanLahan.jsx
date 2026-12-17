import { useEffect, useRef, useState } from "react";
import { createPlot } from "../api.js";
import { MAX_PHOTO_MB, useI18n } from "../i18n.jsx";
import Button from "../ui/Button.jsx";
import { Card, Collapsible, ProgressBar } from "../ui/Card.jsx";
import { ErrorBox } from "../ui/Feedback.jsx";
import { BackHeader } from "../ui/Headers.jsx";
import Icon from "../ui/Icon.jsx";

// Screen 2: Daftarkan lahan. Validation, GPS, area units and upload progress are unchanged from the earlier form;
// elevation (used in scoring), the soil photo and notes sit in "Info tambahan" because the Stitch design leaves them out.

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const CROPS = ["kubis", "tomat", "cabai", "wortel", "kentang", "sawi", "lainnya", "belum_pernah"];
const WATER = ["mata_air", "irigasi", "hujan", "sumur"]; // backend values; the order follows the design
const UNITS = { m2: { label: "m²", toM2: 1 }, tumbak: { label: "tumbak", toM2: 14 }, hektar: { label: "hektar", toM2: 10000 } };

export const inputClass =
  "w-full rounded-md border border-outline-variant bg-surface px-4 py-3 font-body text-body-md text-on-surface placeholder:text-outline outline-none transition-colors duration-[120ms] focus:border-primary focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-error";

function FieldLabel({ htmlFor, children }) {
  return <label htmlFor={htmlFor} className="mb-1 block font-label text-label-md text-on-surface-variant">{children}</label>;
}

function FieldError({ children }) {
  return children ? <p role="alert" className="mt-1 font-body text-body-sm text-error">{children}</p> : null;
}

function Section({ n, title, hint, children }) {
  return (
    <Card className="flex flex-col gap-gutter-md">
      <div className="flex items-center gap-gutter-sm">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-secondary-container font-mono text-mono-sm text-on-secondary-container">{n}</span>
        <h2 className="font-sans text-headline-sm text-on-surface">{title}</h2>
      </div>
      {hint && <p className="-mt-gutter-sm font-body text-body-sm text-on-surface-variant">{hint}</p>}
      {children}
    </Card>
  );
}

function Pill({ active, children, onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full font-label text-label-md transition-colors duration-[120ms] ${active ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface hover:bg-surface-container"} ${className}`}
    >
      {children}
    </button>
  );
}

// People type "1,5" as often as "1.5" for a decimal number.
const toNumber = (v) => Number(String(v).trim().replace(",", "."));

const empty = { name: "", village: "", landmark: "", latitude: "", longitude: "", area: "", unit: "m2", elevation: "", crop: "", otherCrop: "", water_source: "", notes: "" };

export default function DaftarkanLahan({ onCreated, onCancel }) {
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
  const [extraOpen, setExtraOpen] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // Error messages are stored as dictionary keys, so switching language updates them.
  function validate(v, file) {
    const e = {};
    if (!v.name.trim()) e.name = "form.nameRequired";
    if (v.area.trim() !== "" && !(toNumber(v.area) > 0)) e.area = "form.areaInvalid";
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
  const areaM2 = f.area.trim() !== "" && toNumber(f.area) > 0 ? toNumber(f.area) * UNITS[f.unit].toM2 : null;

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
    if (Object.keys(v).length) {
      if (v.elevation || v.photo) setExtraOpen(true); // the error is inside the closed "Info tambahan" card
      return;
    }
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
    <form
      onSubmit={submit}
      // Enter in a one-line field must not save the plot halfway through the form; only "Simpan" saves.
      onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); }}
      noValidate
      autoComplete="off"
      className="flex min-h-screen flex-col"
    >
      <BackHeader title={t("form.title")} subtitle={t("form.intro")} onBack={onCancel} backLabel={t("form.backLabel")} />
      <main className="flex flex-1 flex-col gap-gutter-lg px-gutter-md lg:px-0 pb-24 pt-gutter-lg">
        <Card className="flex flex-col gap-gutter-sm">
          <label htmlFor="nama-lahan" className="font-title text-title-md text-on-surface">{t("form.name")}</label>
          <input id="nama-lahan" className={inputClass} value={f.name} onChange={(e) => update({ name: e.target.value })} placeholder={t("form.namePh")} maxLength={120} aria-invalid={!!errors.name} />
          <FieldError>{msg(errors.name)}</FieldError>
        </Card>

        {/* Desktop: the four numbered sections sit two by two. */}
        <div className="flex flex-col gap-gutter-lg lg:grid lg:grid-cols-2 lg:items-start">
          <Section n={1} title={t("form.s1")}>
            <Button variant="tonal" size="md" icon={f.latitude ? "check" : "my_location"} onClick={useLocation} disabled={locating}>
              {locating ? t("form.locating") : t("form.useLocation")}
            </Button>
            {f.latitude ? (
              <p className="-mt-gutter-sm flex items-center gap-gutter-xs font-label text-label-md text-primary">
                <Icon name="location_on" className="text-[16px]" /> {t("form.locationSaved", { lat: f.latitude, lng: f.longitude })}
              </p>
            ) : (
              <p className="-mt-gutter-sm font-body text-body-sm text-on-surface-variant">{t("form.locationHint")}</p>
            )}
            <div className="grid grid-cols-1 gap-gutter-sm">
              <div>
                <FieldLabel htmlFor="rw-lahan">{t("form.village")}</FieldLabel>
                <input id="rw-lahan" className={`${inputClass} py-2.5`} value={f.village} onChange={(e) => update({ village: e.target.value })} placeholder={t("form.villagePh")} maxLength={120} />
              </div>
              <div>
                <FieldLabel htmlFor="patokan">{t("form.landmarkOpt")}</FieldLabel>
                <input id="patokan" className={`${inputClass} py-2.5`} value={f.landmark} onChange={(e) => update({ landmark: e.target.value })} placeholder={t("form.landmarkPh")} maxLength={200} />
              </div>
            </div>
          </Section>

          <Section n={2} title={t("form.s2")}>
            <div className="flex flex-col gap-gutter-sm">
              <input
                id="luas-lahan"
                name="area"
                type="text"
                autoComplete="off"
                className={`${inputClass} font-mono text-mono-md tabular-nums`}
                inputMode="decimal"
                value={f.area}
                onChange={(e) => update({ area: e.target.value })}
                placeholder={t("form.areaPh")}
                aria-label={t("form.s2")}
                aria-invalid={!!errors.area}
              />
              <div className="grid grid-cols-3 gap-gutter-sm" role="group" aria-label={t("form.s2")}>
                {Object.entries(UNITS).map(([k, u]) => <Pill key={k} active={f.unit === k} onClick={() => update({ unit: k })} className="py-2">{u.label}</Pill>)}
              </div>
              <FieldError>{msg(errors.area)}</FieldError>
              <p className="font-body text-body-sm text-on-surface-variant">
                {areaM2 != null && f.unit !== "m2" ? `${t("form.areaEquals", { n: num(areaM2, 0) })}. ` : ""}
                {f.unit === "hektar" ? t("form.areaHektar") : t("form.areaHint")}
              </p>
            </div>
          </Section>

          <Section n={3} title={t("form.s3")} hint={t("form.s3Hint")}>
            <div className="flex flex-wrap gap-gutter-sm">
              {CROPS.map((c) => (
                <Pill key={c} active={f.crop === c} onClick={() => update({ crop: f.crop === c ? "" : c })} className="px-4 py-2">{t(`crop.${c}`)}</Pill>
              ))}
            </div>
            {f.crop === "lainnya" && (
              <input className={inputClass} value={f.otherCrop} onChange={(e) => update({ otherCrop: e.target.value })} placeholder={t("form.otherCrop")} maxLength={80} aria-label={t("form.otherCrop")} />
            )}
          </Section>

          <Section n={4} title={t("form.s4")}>
            <div className="flex flex-col gap-gutter-sm" role="radiogroup" aria-label={t("form.s4")}>
              {WATER.map((w) => {
                const on = f.water_source === w;
                return (
                  <label key={w} className={`flex cursor-pointer items-start gap-gutter-sm rounded-lg border p-gutter-md transition-colors duration-[120ms] ${on ? "border-primary bg-secondary-container" : "border-outline-variant bg-surface-container-low hover:bg-surface-container"}`}>
                    <input type="radio" name="sumber-air" checked={on} onChange={() => update({ water_source: w })} className="mt-1 h-4 w-4 accent-primary" />
                    <div>
                      <p className={`font-title text-title-md ${on ? "text-on-secondary-container" : "text-on-surface"}`}>{t(`water.${w}`)}</p>
                      <p className={`font-body text-body-sm ${on ? "text-on-secondary-container" : "text-on-surface-variant"}`}>{t(`waterDesc.${w}`)}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </Section>
        </div>

        <Collapsible key={extraOpen ? "open" : "closed"} defaultOpen={extraOpen} icon="add" title={t("form.extra")} subtitle={t("form.extraHint")}>
          <div>
            <FieldLabel htmlFor="elevasi">{t("form.elev")}</FieldLabel>
            <input id="elevasi" className={`${inputClass} font-mono text-mono-md tabular-nums`} inputMode="numeric" value={f.elevation} onChange={(e) => update({ elevation: e.target.value })} placeholder={t("form.elevPh")} aria-invalid={!!errors.elevation} />
            <FieldError>{msg(errors.elevation)}</FieldError>
            <p className="mt-1 font-body text-body-sm text-on-surface-variant">{t("form.elevHint")}</p>
          </div>

          <div>
            <p className="mb-1 font-label text-label-md text-on-surface-variant">{t("form.s5")}</p>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPhoto} className="sr-only" id="plot-photo" />
            {photo && preview ? (
              <div className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
                <img src={preview} alt={t("form.photoPreview")} className="h-48 w-full object-cover" />
                <div className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm">
                  <span className="truncate font-mono text-mono-sm text-on-surface-variant">{photo.name} ({(photo.size / 1024 / 1024).toFixed(2)} MB)</span>
                  <button type="button" onClick={removePhoto} className="font-label text-label-md text-error">{t("common.remove")}</button>
                </div>
              </div>
            ) : (
              <label htmlFor="plot-photo" className="flex h-28 cursor-pointer flex-col items-center justify-center gap-gutter-xs rounded-lg border-2 border-dashed border-outline-variant bg-surface text-center">
                <Icon name="photo_camera" className="text-[22px] text-primary" />
                <span className="font-label text-label-lg text-primary">{t("form.pickPhoto")}</span>
                <span className="font-body text-body-sm text-on-surface-variant">{t("form.photoRules", { mb: MAX_PHOTO_MB })}</span>
              </label>
            )}
            <FieldError>{msg(errors.photo)}</FieldError>
          </div>

          <div>
            <FieldLabel htmlFor="catatan">{t("form.notes")}</FieldLabel>
            <textarea id="catatan" className={inputClass} rows={3} value={f.notes} onChange={(e) => update({ notes: e.target.value })} placeholder={t("form.notesPh")} maxLength={2000} />
          </div>
        </Collapsible>

        {busy && (
          <div aria-live="polite" className="flex flex-col gap-gutter-xs">
            <ProgressBar percent={photo ? progress : 100} label={t("form.saving")} />
            <p className="font-body text-body-sm text-on-surface-variant">{photo ? t("form.uploading", { n: progress }) : t("form.saving")}</p>
          </div>
        )}
        {serverError && <ErrorBox>{serverError}</ErrorBox>}

        <Button type="submit" disabled={busy} className="lg:w-auto lg:self-end lg:px-10">{busy ? t("form.saving") : t("form.save")}</Button>
      </main>
    </form>
  );
}
