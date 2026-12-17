"""Crop classifier trained in Google Colab on a public vegetable dataset (Random Forest, 15 crops).

Files in models/: crop_model.joblib (the model) and crop_model_meta.json (feature order, class names, accuracy).
Inputs: Temperature (deg C), Humidity (%), pH, Rainfall (mm). Output: one probability per crop.

IMPORTANT, for the report and for users: the 100% hold-out accuracy in crop_model_meta.json is accuracy on the
held-out part of a public dataset. It shows that the model fits that dataset (the crops there are separated by
bands of temperature, humidity and rainfall). It does not predict how well the model works in Desa Cibodas.
So the app never ranks crops with this model alone: app/scoring.py blends it with the rule-based score.
"""
import json
import logging
import threading
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .config import get_settings

log = logging.getLogger("siap.crop_model")

# Class name in crop_model_meta.json -> key in crop_profiles. The other 8 crops have no growing guide in the app.
CLASS_TO_CROP_KEY = {
    "Cabbage": "kubis", "Carrot": "wortel", "Tomato": "tomat", "Green Chillies": "cabai",
    "Potato": "kentang", "Onion": "bawang_merah", "French Beans": "buncis",
}
CLASS_NAMES_ID = {
    "Beetroot": "Bit", "Broccoli": "Brokoli", "Cabbage": "Kubis", "Carrot": "Wortel", "Cauliflower": "Kembang kol",
    "French Beans": "Buncis", "Garlic": "Bawang putih", "Green Chillies": "Cabai hijau", "Green Peas": "Kacang polong",
    "Lettuce": "Selada", "Onion": "Bawang bombay", "Potato": "Kentang", "Radish": "Lobak", "Spinach": "Bayam",
    "Tomato": "Tomat",
}
# Inputs outside these limits are far from anything the model can have seen; the app then skips the model.
INPUT_LIMITS = {"Temperature": (0, 45), "Humidity": (10, 100), "pH": (3.5, 9.5), "Rainfall": (50, 4000)}


class CropModelUnavailable(RuntimeError):
    pass


@dataclass
class CropPrediction:
    probabilities: dict[str, float]   # every class, 0..1
    inputs: dict[str, float]


class CropModel:
    def __init__(self, model_dir: Path):
        d = Path(model_dir)
        try:
            import joblib
            self.meta = json.loads((d / "crop_model_meta.json").read_text(encoding="utf-8"))
            self.model = joblib.load(d / "crop_model.joblib")
        except Exception as exc:  # missing files, missing scikit-learn, wrong version
            raise CropModelUnavailable(f"Could not load the crop model from {d}: {exc}") from exc
        self.features: list[str] = self.meta["features"]
        self.classes: list[str] = [str(c) for c in self.model.classes_]
        if self.features != ["Temperature", "Humidity", "pH", "Rainfall"]:
            raise CropModelUnavailable(f"Unexpected feature list {self.features}")

    def in_range(self, values: dict[str, float]) -> bool:
        return all(INPUT_LIMITS[k][0] <= v <= INPUT_LIMITS[k][1] for k, v in values.items())

    def predict(self, temperature: float, humidity: float, ph: float, rainfall: float) -> CropPrediction:
        values = {"Temperature": temperature, "Humidity": humidity, "pH": ph, "Rainfall": rainfall}
        x = np.array([[values[f] for f in self.features]], dtype=float)
        p = self.model.predict_proba(x)[0]
        return CropPrediction({c: round(float(v), 4) for c, v in zip(self.classes, p)}, values)


_model: CropModel | None = None
_lock = threading.Lock()


def get_crop_model() -> CropModel:
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                _model = CropModel(Path(get_settings().soil_model_dir))
                log.info("Crop model loaded: %d classes", len(_model.classes))
    return _model


def reset_crop_model() -> None:
    global _model
    _model = None
