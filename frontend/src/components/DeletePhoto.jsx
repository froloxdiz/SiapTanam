import { useState } from "react";
import { deletePhoto } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { ErrorBox } from "./ui.jsx";

// Asks for confirmation, then deletes the photo on the server. Calls onDeleted() when it is gone
// (a photo that is already gone, 404, counts as deleted too).
export function DeletePhotoPanel({ plotId, photoId, onCancel, onDeleted }) {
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
    <div role="alertdialog" aria-label={t("photo.delete")} className="space-y-2 rounded-xl border border-danger/40 bg-white p-3 text-xs shadow-sm">
      <p className="text-sm">{t("photo.deleteAsk")}</p>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-lg border border-line py-2 font-semibold disabled:opacity-60">{t("common.cancel")}</button>
        <button type="button" onClick={confirm} disabled={busy} data-testid="confirm-delete-photo" className="rounded-lg bg-danger py-2 font-semibold text-white disabled:opacity-60">
          {busy ? t("photo.deleting") : t("photo.deleteYes")}
        </button>
      </div>
    </div>
  );
}
