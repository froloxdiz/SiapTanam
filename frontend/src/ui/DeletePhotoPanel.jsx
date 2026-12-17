import { useState } from "react";
import { deletePhoto } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { ErrorBox } from "./Feedback.jsx";
import Icon from "./Icon.jsx";

// Asks for confirmation, then deletes the photo on the server. Calls onDeleted() when it is gone
// (a photo that is already gone, 404, counts as deleted too).
export default function DeletePhotoPanel({ plotId, photoId, onCancel, onDeleted }) {
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setBusy(true); setError("");
    try {
      await deletePhoto(plotId, photoId);
      onDeleted();
    } catch (err) {
      if (err.code === "photo_not_found") return onDeleted();
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div role="alertdialog" aria-label={t("photo.delete")} className="flex flex-col gap-gutter-sm rounded-xl border border-error/40 bg-surface-container-lowest p-gutter-md">
      <div className="flex items-start gap-gutter-sm">
        <Icon name="delete" className="mt-0.5 text-[20px] text-error" />
        <p className="font-body text-body-sm text-on-surface">{t("photo.deleteAsk")}</p>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="grid grid-cols-2 gap-gutter-sm">
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-full border border-outline-variant px-4 py-2.5 font-label text-label-lg text-on-surface disabled:opacity-60">{t("common.cancel")}</button>
        <button type="button" onClick={confirm} disabled={busy} data-testid="confirm-delete-photo" className="rounded-full bg-error px-4 py-2.5 font-label text-label-lg text-white disabled:opacity-60">
          {busy ? t("photo.deleting") : t("photo.deleteYes")}
        </button>
      </div>
    </div>
  );
}
