"""Soil photo classifier: runs the MobileNetV2 model trained in Google Colab (4 soil classes).

Files (in the project's models/ folder, or SOIL_MODEL_DIR):
    soil_model.onnx    the same trained weights exported to ONNX, run with onnxruntime (small, fast install)
    soil_model.keras   the model exactly as saved from Colab, run with Keras (needs `pip install tensorflow`)
    soil_labels.json   class names in the model's output order

SOIL_MODEL_BACKEND = auto | onnx | keras. "auto" uses ONNX when its file and onnxruntime exist, otherwise Keras.

Input: an RGB image resized to 224 x 224 with raw 0..255 pixel values. The model rescales to [-1, 1] itself
(its first layer is Rescaling), so no extra normalisation is done here.
"""
import json
import logging
import threading
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from .config import get_settings

log = logging.getLogger("siap.soil_model")
IMG_SIZE = 224


class ModelUnavailable(RuntimeError):
    """The model files or the runtime library are missing, or the model could not be loaded."""


@dataclass
class Prediction:
    label: str                      # class name from soil_labels.json, e.g. "Red soil"
    score: float                    # probability of that class, 0..1
    probabilities: dict[str, float]  # every class, in label order
    model_name: str                 # which backend and file produced it


class SoilModel:
    def __init__(self, model_dir: Path, backend: str = "auto"):
        self.dir = Path(model_dir)
        labels_file = self.dir / "soil_labels.json"
        if not labels_file.exists():
            raise ModelUnavailable(f"Missing {labels_file}")
        self.labels: list[str] = json.loads(labels_file.read_text(encoding="utf-8"))
        self._lock = threading.Lock()
        self._predict, self.name = self._load(backend)

    # ---- loading
    def _load(self, backend: str):
        onnx_file, keras_file = self.dir / "soil_model.onnx", self.dir / "soil_model.keras"
        errors = []
        if backend in ("auto", "onnx") and onnx_file.exists():
            try:
                return self._load_onnx(onnx_file)
            except Exception as exc:  # noqa: BLE001 - report and try the next backend
                errors.append(f"onnx: {exc}")
        if backend in ("auto", "keras") and keras_file.exists():
            try:
                return self._load_keras(keras_file)
            except Exception as exc:  # noqa: BLE001
                errors.append(f"keras: {exc}")
        raise ModelUnavailable(
            "Could not load the soil model from %s (backend=%s). %s" % (self.dir, backend, "; ".join(errors) or "No model file found.")
        )

    def _load_onnx(self, path: Path):
        import onnxruntime as ort

        session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
        name = session.get_inputs()[0].name

        def predict(batch: np.ndarray) -> np.ndarray:
            return session.run(None, {name: batch})[0]

        return predict, f"onnx:{path.name}"

    def _load_keras(self, path: Path):
        import os
        os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
        import keras

        model = keras.saving.load_model(str(path), compile=False)

        def predict(batch: np.ndarray) -> np.ndarray:
            return np.asarray(model.predict(batch, verbose=0))

        return predict, f"keras:{path.name}"

    # ---- inference
    @staticmethod
    def preprocess(data: bytes) -> np.ndarray:
        with Image.open(BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img)  # phone photos often store rotation in EXIF
            img = img.convert("RGB").resize((IMG_SIZE, IMG_SIZE), Image.BILINEAR)
            return np.asarray(img, dtype=np.float32)[None, ...]

    def predict(self, data: bytes) -> Prediction:
        batch = self.preprocess(data)
        with self._lock:  # one inference at a time keeps memory flat on a small server
            probs = np.asarray(self._predict(batch))[0].astype(float)
        if probs.shape[0] != len(self.labels):
            raise ModelUnavailable(f"The model returns {probs.shape[0]} classes but soil_labels.json has {len(self.labels)}.")
        i = int(np.argmax(probs))
        return Prediction(
            label=self.labels[i], score=float(probs[i]),
            probabilities={l: round(float(p), 4) for l, p in zip(self.labels, probs)},
            model_name=self.name,
        )


_model: SoilModel | None = None
_load_lock = threading.Lock()


def get_soil_model() -> SoilModel:
    """Load the model on first use and keep it in memory."""
    global _model
    if _model is None:
        with _load_lock:
            if _model is None:
                s = get_settings()
                _model = SoilModel(Path(s.soil_model_dir), s.soil_model_backend)
                log.info("Soil model loaded: %s, classes=%s", _model.name, _model.labels)
    return _model


def reset_soil_model() -> None:
    """Forget the loaded model (used by tests)."""
    global _model
    _model = None
