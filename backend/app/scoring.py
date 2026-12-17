"""Soil type mapping and rule-based crop scoring (Increments 3 and 4).

The soil type comes from the trained photo model (app/soil_model.py): `soil_from_model_label` turns its class
name into a soil key, and `traits_for` gives the typical colour and texture of that class. For development
without the model there is still a deterministic sample generator (`derive_soil_analysis`, SOIL_ANALYSIS_MODE=sample):
it hashes the plot id and photo name, and every result it makes is stored with is_sample_data = true.

Crop scoring is rule-based (it is not a trained model). It compares the latest sensor values, the detected soil type and the optional elevation with
the ranges in the crop_profiles table. A factor with no value is skipped and the remaining weights are
re-normalized, so a plot without elevation (or without sensor data yet) still gets a fair score.
"""
import hashlib
import uuid
from dataclasses import dataclass, field

from .models import CropProfile, SensorReading

# ---------------------------------------------------------------- soil classes from the trained model

# Class name in models/soil_labels.json -> soil key used by crop_profiles, the API and the dictionaries.
MODEL_SOIL_KEYS = {
    "alluvial soil": "aluvial",
    "black soil": "tanah_hitam",
    "clay soil": "liat",
    "red soil": "tanah_merah",
}
# Typical colour and texture of each class. These come from the class, not from reading pixels.
SOIL_TRAITS = {
    "aluvial": ("cokelat", "halus_gembur"),
    "tanah_hitam": ("hitam_kecokelatan", "halus_lengket"),
    "liat": ("abu_kecokelatan", "halus_lengket"),
    "tanah_merah": ("merah_kecokelatan", "agak_halus_menggumpal"),
}


def soil_from_model_label(label: str) -> str:
    """'Red soil' -> 'tanah_merah'. An unknown class keeps a readable key so the app does not crash."""
    key = label.strip().lower()
    return MODEL_SOIL_KEYS.get(key) or "_".join(key.replace("soil", "").split()) or "tidak_dikenal"


def traits_for(soil_type: str) -> tuple[str, str]:
    return SOIL_TRAITS.get(soil_type) or (_COLOR.get(soil_type, "cokelat"), _TEXTURE.get(soil_type, "agak_halus_menggumpal"))


# ---------------------------------------------------------------- sample soil analysis (SOIL_ANALYSIS_MODE=sample)

SOIL_TYPES = ["lempung", "lempung_berpasir", "liat", "pasir", "andosol"]
# Share of hash space per type. Lempung is the most common, to keep demos realistic for West Java.
_SOIL_WEIGHTS = [45, 25, 12, 8, 10]

_COLOR = {  # soil type -> soil colour key
    "lempung": "cokelat_tua",
    "lempung_berpasir": "cokelat",
    "liat": "abu_kecokelatan",
    "pasir": "cokelat_muda",
    "andosol": "hitam_kecokelatan",
}
_TEXTURE = {  # soil type -> texture key
    "lempung": "agak_halus_menggumpal",
    "lempung_berpasir": "agak_kasar_gembur",
    "liat": "halus_lengket",
    "pasir": "kasar_lepas",
    "andosol": "halus_gembur",
}


def _digest(plot_id: uuid.UUID, photo_name: str) -> int:
    return int.from_bytes(hashlib.sha256(f"{plot_id}|{photo_name}".encode()).digest()[:8], "big")


def moisture_label(moisture_pct: float | None, fallback_hash: int) -> str:
    """How wet the soil looks: lembap, agak_lembap, agak_kering or kering."""
    if moisture_pct is None:  # no sensor yet: pick from the hash so the result stays stable
        return ["lembap", "agak_lembap", "agak_lembap", "agak_kering"][fallback_hash % 4]
    if moisture_pct >= 70:
        return "lembap"
    if moisture_pct >= 50:
        return "agak_lembap"
    if moisture_pct >= 30:
        return "agak_kering"
    return "kering"


def confidence_label(score: float) -> str:
    return "tinggi" if score >= 0.8 else "sedang" if score >= 0.65 else "rendah"


@dataclass
class SoilResult:
    soil_type: str
    confidence_score: float
    confidence_label: str
    warna_tanah: str
    tekstur: str
    tampak_lembap: str


def derive_soil_analysis(plot_id: uuid.UUID, photo_name: str, moisture_pct: float | None) -> SoilResult:
    h = _digest(plot_id, photo_name)
    pick = h % sum(_SOIL_WEIGHTS)
    soil = SOIL_TYPES[-1]
    for name, w in zip(SOIL_TYPES, _SOIL_WEIGHTS):
        if pick < w:
            soil = name
            break
        pick -= w
    score = round(0.6 + ((h >> 16) % 31) / 100, 2)  # 0.60 .. 0.90
    return SoilResult(
        soil_type=soil,
        confidence_score=score,
        confidence_label=confidence_label(score),
        warna_tanah=_COLOR[soil],
        tekstur=_TEXTURE[soil],
        tampak_lembap=moisture_label(moisture_pct, h >> 32),
    )


# ---------------------------------------------------------------- crop suitability

WEIGHTS = {"ph": 0.20, "moisture": 0.25, "temperature": 0.25, "soil": 0.15, "elevation": 0.15}
# How far outside the ideal range a value can be before its factor score reaches zero.
_SPAN = {"ph": 1.0, "temperature": 6.0, "moisture": 20.0, "elevation": 500.0}
_TOLERATED = 0.7  # factor score inside a crop's "tolerated" band (above ideal, up to the tolerance limit)

# A soil quality in a crop profile matches these detectable soil types.
_QUALITY = {
    "gembur": {"lempung_berpasir", "andosol", "lempung"},
    "berdrainase_baik": {"lempung_berpasir", "lempung", "andosol", "pasir"},
}


def range_score(value: float, lo: float, hi: float, span: float, tol_max: float | None = None) -> float:
    if lo <= value <= hi:
        return 1.0
    if tol_max is not None and hi < value <= tol_max:
        return _TOLERATED
    d = lo - value if value < lo else value - (tol_max if tol_max is not None and value > hi else hi)
    return max(0.0, 1.0 - d / span)


# How well each class from the photo model suits a crop's preferred soil keys (a texture or a quality).
# Approximate agronomy: aluvial = fertile loamy river soil, tanah_hitam = dark, fertile, holds water (poor drainage),
# tanah_merah = red, well drained but acidic and less fertile, liat = heavy clay (see the default branch below).
_AFFINITY = {
    "aluvial": {"lempung": 0.9, "lempung_berpasir": 0.85, "gembur": 0.85, "berdrainase_baik": 0.85, "andosol": 0.8, "_": 0.7},
    "tanah_hitam": {"andosol": 0.9, "lempung": 0.8, "gembur": 0.75, "lempung_berpasir": 0.7, "berdrainase_baik": 0.5, "_": 0.55},
    "tanah_merah": {"lempung": 0.7, "berdrainase_baik": 0.75, "lempung_berpasir": 0.65, "gembur": 0.6, "andosol": 0.6, "_": 0.5},
}


def soil_score(soil_type: str, textures: list[str]) -> float:
    if soil_type in _AFFINITY:
        aff = _AFFINITY[soil_type]
        return max((aff.get(t, aff["_"]) for t in textures), default=aff["_"])
    for i, t in enumerate(textures):
        if t == soil_type:
            return 1.0 if i == 0 else 0.9
    for t in textures:
        if soil_type in _QUALITY.get(t, ()):
            return 0.85
    # Not preferred: loamy soils are forgiving, pure sand or clay are not.
    return 0.5 if soil_type in ("lempung", "lempung_berpasir", "andosol") else 0.3


def tier_for(score: int) -> str:
    if score >= 80:
        return "sangat_cocok"
    if score >= 65:
        return "cocok"
    if score >= 50:
        return "cukup"
    return "kurang_cocok"


@dataclass
class Inputs:
    ph: float | None = None
    temperature: float | None = None
    temperature_source: str | None = None  # soil | air
    moisture: float | None = None
    soil_type: str | None = None
    elevation: int | None = None
    area_m2: float | None = None

    def as_dict(self) -> dict:
        return {
            "ph": self.ph, "temperature_c": self.temperature, "temperature_source": self.temperature_source,
            "moisture_pct": self.moisture, "soil_type": self.soil_type,
            "elevation_mdpl": self.elevation, "area_m2": self.area_m2,
        }

    def factors_used(self) -> list[str]:
        used = []
        if self.ph is not None: used.append("ph")
        if self.temperature is not None: used.append("temperature")
        if self.moisture is not None: used.append("moisture")
        if self.soil_type is not None: used.append("soil")
        if self.elevation is not None: used.append("elevation")
        return used


def inputs_from(reading: SensorReading | None, soil_type: str | None, elevation: int | None, area) -> Inputs:
    i = Inputs(soil_type=soil_type, elevation=elevation, area_m2=float(area) if area is not None else None)
    if reading is not None:
        i.ph = reading.soil_ph
        i.moisture = reading.soil_moisture_pct
        if reading.soil_temperature_c is not None:
            i.temperature, i.temperature_source = reading.soil_temperature_c, "soil"
        elif reading.air_temperature_c is not None:
            i.temperature, i.temperature_source = reading.air_temperature_c, "air"
    return i


def factor_scores(profile: CropProfile, i: Inputs) -> dict[str, float]:
    """Score 0..1 for each factor that has an input value."""
    out: dict[str, float] = {}
    if i.ph is not None:
        out["ph"] = range_score(i.ph, profile.ph_min, profile.ph_max, _SPAN["ph"], profile.ph_tol_max)
    if i.temperature is not None:
        out["temperature"] = range_score(
            i.temperature, profile.temp_min, profile.temp_max, _SPAN["temperature"], profile.temp_tol_max
        )
    if i.moisture is not None:
        out["moisture"] = range_score(i.moisture, profile.moisture_min, profile.moisture_max, _SPAN["moisture"])
    if i.soil_type is not None:
        out["soil"] = soil_score(i.soil_type, profile.soil_textures)
    if i.elevation is not None:
        out["elevation"] = range_score(i.elevation, profile.elev_min, profile.elev_max, _SPAN["elevation"])
    return {k: round(v, 3) for k, v in out.items()}


def total_score(factors: dict[str, float]) -> int:
    """Weighted mean of the available factors, weights re-normalized over what is present."""
    if not factors:
        return 0
    weight = sum(WEIGHTS[k] for k in factors)
    return round(100 * sum(WEIGHTS[k] * v for k, v in factors.items()) / weight)


@dataclass
class RankedCrop:
    profile: CropProfile
    score: int
    tier: str
    factors: dict[str, float] = field(default_factory=dict)


def rank_crops(profiles: list[CropProfile], i: Inputs) -> list[RankedCrop]:
    ranked = []
    for p in profiles:
        f = factor_scores(p, i)
        s = total_score(f)
        ranked.append(RankedCrop(p, s, tier_for(s), f))
    ranked.sort(key=lambda r: (-r.score, r.profile.name))
    return ranked
