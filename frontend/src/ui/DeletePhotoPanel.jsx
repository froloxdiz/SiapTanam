import { useState } from "react";
import { deletePhoto, deletePlot } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { ErrorBox } from "./Feedback.jsx";
import Icon from "./Icon.jsx";

// Asks for confirmation, then runs `remove()` on the server. Calls onDeleted() when the thing is gone
// (an error with `goneCode`, a 404 for something already deleted, counts as deleted too).
function ConfirmDeletePanel({ label, question, remove, goneCode, onCancel, onDeleted, testId }) {
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setBusy(true); setError("");
    try {
      await remove();
      onDeleted();
    } catch (err) {
      if (err.code === goneCode) return onDeleted();
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div role="alertdialog" aria-label={label} className="flex flex-col gap-gutter-sm rounded-xl border border-error/40 bg-surface-container-lowest p-gutter-md">
      <div className="flex items-start gap-gutter-sm">
        <Icon name="delete" className="mt-0.5 text-[20px] text-error" />
        <p className="font-body text-body-sm text-on-surface">{question}</p>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="grid grid-cols-2 gap-gutter-sm">
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-full border border-outline-variant px-4 py-2.5 font-label text-label-lg text-on-surface disabled:opacity-60">{t("common.cancel")}</button>
        <button type="button" onClick={confirm} disabled={busy} data-testid={testId} className="rounded-full bg-error px-4 py-2.5 font-label text-label-lg text-white disabled:opacity-60">
          {busy ? t("photo.deleting") : t("photo.deleteYes")}
        </button>
      </div>
    </div>
  );
}

export default function DeletePhotoPanel({ plotId, photoId, onCancel, onDeleted }) {
  const { t } = useI18n();
  return (
    <ConfirmDeletePanel
      label={t("photo.delete")}
      question={t("photo.deleteAsk")}
      remove={() => deletePhoto(plotId, photoId)}
      goneCode="photo_not_found"
      onCancel={onCancel}
      onDeleted={onDeleted}
      testId="confirm-delete-photo"
    />
  );
}

// Deleting a plot also deletes its photos, sensor readings, analyses and recommendations.
export function DeletePlotPanel({ plot, onCancel, onDeleted }) {
  const { t } = useI18n();
  return (
    <ConfirmDeletePanel
      label={t("plot.delete")}
      question={t("plot.deleteAsk", { name: plot.name })}
      remove={() => deletePlot(plot.id)}
      goneCode="plot_not_found"
      onCancel={onCancel}
      onDeleted={onDeleted}
      testId="confirm-delete-plot"
    />
  );
}
