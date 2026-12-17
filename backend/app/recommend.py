"""Deterministic recommendation, explanation templates and warnings (Increment 4).

No language model is used. Every sentence comes from a template below, filled with the plot's real
values and the top crop's crop_profiles ranges. Each text is produced in Bahasa Indonesia ("id") and
English ("en") so the website's ID/EN switch can show it without a second request.
"""
from dataclasses import dataclass
from datetime import date, timedelta

from .models import CropProfile
from .scoring import Inputs, RankedCrop, soil_score

RAINFALL_FLAGS = ("kering", "cukup", "lebat")
# Assumed rain per week for each flag, in mm. A flag is an input, not a weather forecast.
RAIN_MM = {"kering": 10.0, "cukup": 50.0, "lebat": 120.0}

SOIL_LABEL = {
    "lempung": {"id": "lempung", "en": "loam"},
    "lempung_berpasir": {"id": "lempung berpasir", "en": "sandy loam"},
    "liat": {"id": "liat", "en": "clay"},
    "pasir": {"id": "pasir", "en": "sand"},
    "andosol": {"id": "andosol", "en": "andosol (volcanic soil)"},
    "aluvial": {"id": "aluvial", "en": "alluvial soil"},
    "tanah_hitam": {"id": "tanah hitam", "en": "black soil"},
    "tanah_merah": {"id": "tanah merah", "en": "red soil"},
    "gembur": {"id": "gembur", "en": "crumbly"},
    "berdrainase_baik": {"id": "berdrainase baik", "en": "well drained"},
}
CROP_EN = {
    "kubis": "cabbage", "wortel": "carrot", "tomat": "tomato", "cabai": "chili", "kentang": "potato",
    "bawang_merah": "shallot", "buncis": "green bean",
}
UNIT_LABEL = {
    "bibit": {"id": "bibit", "en": "seedlings"},
    "gram": {"id": "gram", "en": "g"},
    "umbi": {"id": "umbi", "en": "tubers"},
}

# ------------------------------------------------------------------ text templates
T = {
    # reasons (Kenapa <crop>?)
    "soil_ok": ("Tanah {soil} cocok untuk {crop} (tekstur ideal: {textures}).",
                "{soil} soil suits {crop} (ideal texture: {textures})."),
    "soil_poor": ("Tanah {soil} kurang cocok untuk {crop} (tekstur ideal: {textures}).",
                  "{soil} soil is not ideal for {crop} (ideal texture: {textures})."),
    "ph_ok": ("pH {v} sesuai untuk {crop} (ideal {lo}–{hi}).",
              "pH {v} suits {crop} (ideal {lo}–{hi})."),
    "ph_tol": ("pH {v} masih bisa ditoleransi {crop} (ideal {lo}–{hi}, paling tinggi {tol}).",
               "pH {v} is still tolerated by {crop} (ideal {lo}–{hi}, up to {tol})."),
    "ph_low": ("pH {v} di bawah kisaran ideal {lo}–{hi} untuk {crop}.",
               "pH {v} is below the ideal {lo}–{hi} for {crop}."),
    "ph_high": ("pH {v} di atas kisaran ideal {lo}–{hi} untuk {crop}.",
                "pH {v} is above the ideal {lo}–{hi} for {crop}."),
    "temp_ok": ("{what} {v} °C sesuai untuk {crop} (ideal {lo}–{hi} °C).",
                "{what} {v} °C suits {crop} (ideal {lo}–{hi} °C)."),
    "temp_tol": ("{what} {v} °C masih bisa ditoleransi {crop} (ideal {lo}–{hi} °C, paling tinggi {tol} °C).",
                 "{what} {v} °C is still tolerated by {crop} (ideal {lo}–{hi} °C, up to {tol} °C)."),
    "temp_low": ("{what} {v} °C lebih dingin dari kisaran ideal {lo}–{hi} °C untuk {crop}.",
                 "{what} {v} °C is cooler than the ideal {lo}–{hi} °C for {crop}."),
    "temp_high": ("{what} {v} °C lebih panas dari kisaran ideal {lo}–{hi} °C untuk {crop}.",
                  "{what} {v} °C is warmer than the ideal {lo}–{hi} °C for {crop}."),
    "moist_ok": ("Kelembapan tanah {v}% sesuai untuk {crop} (ideal {lo}–{hi}%).",
                 "Soil moisture {v}% suits {crop} (ideal {lo}–{hi}%)."),
    "moist_low": ("Kelembapan tanah {v}% di bawah kisaran ideal {lo}–{hi}% untuk {crop}.",
                  "Soil moisture {v}% is below the ideal {lo}–{hi}% for {crop}."),
    "moist_high": ("Kelembapan tanah {v}% di atas kisaran ideal {lo}–{hi}% untuk {crop}.",
                   "Soil moisture {v}% is above the ideal {lo}–{hi}% for {crop}."),
    "elev_ok": ("Ketinggian lahan {v} mdpl berada dalam kisaran {lo}–{hi} mdpl untuk {crop}.",
                "Plot elevation {v} masl is inside the {lo}–{hi} masl range for {crop}."),
    "elev_out": ("Ketinggian lahan {v} mdpl di luar kisaran {lo}–{hi} mdpl untuk {crop}.",
                 "Plot elevation {v} masl is outside the {lo}–{hi} masl range for {crop}."),
    "no_sensor": ("Belum ada data sensor, jadi pH, suhu, dan kelembapan belum ikut dihitung.",
                  "There is no sensor data yet, so pH, temperature and moisture were not counted."),
    # planting window notes
    "win_cukup": ("Curah hujan dianggap cukup{src}; belum ada tanda cuaca ekstrem.",
                  "Rainfall is assumed to be sufficient{src}; no sign of extreme weather."),
    "win_lebat": ("Hujan lebat dianggap akan datang{src}. Awal tanam ditunda satu minggu agar bibit tidak tergenang.",
                  "Heavy rain is assumed{src}. The start is pushed back one week so seedlings are not flooded."),
    "win_kering": ("Curah hujan dianggap rendah{src}. Pastikan ada sumber air sebelum mulai tanam.",
                   "Rainfall is assumed to be low{src}. Make sure there is a water source before planting."),
    # estimates
    "water_skip": ("Tunda siram dulu", "Hold off watering"),
    "water_add": ("Sekitar {l} L per minggu", "About {l} L per week"),
    "water_topup": ("Hujan cukup, tetapi tanah kering. Siram sedikit", "Rain covers the week, but the soil is dry. Water lightly"),
    "water_add_mm": ("Sekitar {mm} mm per minggu", "About {mm} mm per week"),
    "fert_note": ("Bagi 2 kali · {kg} kg", "Split in 2 · {kg} kg"),
    "fert_note_nokg": ("Bagi 2 kali", "Split in 2"),
    "seed_note": ("{area} m²", "{area} m²"),
    "seed_qty": ("±{q} {unit}", "≈{q} {unit}"),
    # warnings
    "w_pupuk_rain": ("Jangan memupuk 2 hari sebelum hujan lebat. Pupuk bisa hanyut ke parit dan mencemari air.",
                     "Do not fertilize within 2 days before heavy rain. Fertilizer can wash into ditches and pollute water."),
    "w_pupuk_ph": ("pH {v} di luar kisaran ideal {lo}–{hi} untuk {crop}. Tanyakan ke penyuluh pertanian cara menyesuaikan pH dan pupuk.",
                   "pH {v} is outside the ideal {lo}–{hi} for {crop}. Ask an agricultural extension officer how to adjust pH and fertilizer."),
    "w_pupuk_ok": ("Pakai pupuk dasar sesuai takaran{kg}. Bagi dalam 2 kali pemberian.",
                   "Use base fertilizer at the planned rate{kg}. Split it into 2 applications."),
    "w_air_high": ("Kelembapan tanah {v}% di atas kisaran {lo}–{hi}%. Tunda penyiraman dan pastikan parit lancar.",
                   "Soil moisture {v}% is above {lo}–{hi}%. Hold off watering and keep the ditches clear."),
    "w_air_low": ("Kelembapan tanah {v}% di bawah kisaran {lo}–{hi}% untuk {crop}. Siram secukupnya, pagi atau sore.",
                  "Soil moisture {v}% is below {lo}–{hi}% for {crop}. Water moderately, morning or evening."),
    "w_air_dry": ("Curah hujan dianggap rendah. Siapkan sumber air sebelum tanam.",
                  "Rainfall is assumed to be low. Arrange a water source before planting."),
    "w_air_wet": ("Hujan lebat dianggap akan datang. Pastikan saluran air lancar agar tanah tidak tergenang.",
                  "Heavy rain is assumed. Keep drainage clear so the soil does not flood."),
    "w_air_ok": ("Kelembapan tanah {v}% sesuai untuk {crop}. Pantau terus setiap minggu.",
                 "Soil moisture {v}% suits {crop}. Keep checking every week."),
    "w_air_nodata": ("Belum ada data sensor kelembapan tanah. Pantau tanah secara manual.",
                     "There is no soil moisture sensor data yet. Check the soil by hand."),
    "w_lahan_elev": ("Ketinggian {v} mdpl di luar kisaran ideal {lo}–{hi} mdpl untuk {crop}. Hasil bisa kurang optimal.",
                     "Elevation {v} masl is outside the ideal {lo}–{hi} masl for {crop}. Yields may be lower."),
    "w_lahan_soil": ("Tanah {soil} kurang ideal untuk {crop}. Tambahkan bahan organik atau kompos untuk memperbaiki struktur.",
                     "{soil} soil is not ideal for {crop}. Add organic matter or compost to improve the structure."),
    "w_lahan_ok": ("Gunakan lahan yang sudah ada. Tidak perlu membuka lahan baru.",
                   "Use the plot you already have. There is no need to clear new land."),
    "w_lahan_noelev": (" Isi ketinggian lahan (mdpl) agar penilaian lebih lengkap.",
                       " Fill in the plot elevation (masl) for a more complete assessment."),
}


def _num(v, lang: str) -> str:
    """Format a number for a language: 6.2 -> '6,2' (id) / '6.2' (en); 1250 -> '1.250' / '1,250'."""
    if isinstance(v, float) and not v.is_integer():
        s = f"{v:.1f}"
        return s.replace(".", ",") if lang == "id" else s
    s = f"{int(round(v)):,}"
    return s.replace(",", ".") if lang == "id" else s


def d1(v: float) -> dict:
    """One decimal place in both languages (used for pH, so 6.0 stays '6,0')."""
    return {"id": f"{v:.1f}".replace(".", ","), "en": f"{v:.1f}"}


def render(key: str, **params) -> dict:
    """Fill a template in both languages. A param may be a number, a string, or {"id":..,"en":..}."""
    out = {}
    for i, lang in enumerate(("id", "en")):
        vals = {}
        for k, v in params.items():
            if isinstance(v, dict):
                vals[k] = v[lang]
            elif isinstance(v, (int, float)) and not isinstance(v, bool):
                vals[k] = _num(float(v) if isinstance(v, float) else v, lang)
            else:
                vals[k] = v
        text = T[key][i].format(**vals)
        # A sentence starts with a capital letter, except "pH" which is always written that way.
        out[lang] = text if text[:2] == "pH" or not text[:1].islower() else text[0].upper() + text[1:]
    return out


def _crop(p: CropProfile) -> dict:
    return {"id": p.name, "en": CROP_EN.get(p.key, p.name.lower())}


def _soil(key: str) -> dict:
    return SOIL_LABEL.get(key, {"id": key.replace("_", " "), "en": key.replace("_", " ")})


def _textures(p: CropProfile) -> dict:
    return {l: " / ".join(_soil(t)[l] for t in p.soil_textures) for l in ("id", "en")}


def classify(v: float, lo: float, hi: float, tol: float | None = None) -> str:
    if lo <= v <= hi:
        return "ok"
    if tol is not None and hi < v <= tol:
        return "tol"
    return "low" if v < lo else "high"


# ------------------------------------------------------------------ pieces
def build_reasons(top: RankedCrop, i: Inputs) -> list[dict]:
    p, crop = top.profile, _crop(top.profile)
    out: list[dict] = []

    def add(code: str, key: str, **params):
        out.append({"code": code, "text": render(key, crop=crop, **params)})

    if i.soil_type:
        good = soil_score(i.soil_type, p.soil_textures) >= 0.85
        add("soil", "soil_ok" if good else "soil_poor", soil=_soil(i.soil_type), textures=_textures(p))
    if i.ph is not None:
        c = classify(i.ph, p.ph_min, p.ph_max, p.ph_tol_max)
        add("ph", f"ph_{c}", v=d1(i.ph), lo=d1(p.ph_min), hi=d1(p.ph_max), tol=d1(p.ph_tol_max or 0.0))
    if i.moisture is not None:
        c = classify(i.moisture, p.moisture_min, p.moisture_max)
        add("moisture", f"moist_{c}", v=i.moisture, lo=p.moisture_min, hi=p.moisture_max)
    if i.temperature is not None:
        what = {"id": "Suhu tanah", "en": "Soil temperature"} if i.temperature_source == "soil" else \
               {"id": "Suhu udara", "en": "Air temperature"}
        c = classify(i.temperature, p.temp_min, p.temp_max, p.temp_tol_max)
        add("temperature", f"temp_{c}", what=what, v=i.temperature, lo=p.temp_min, hi=p.temp_max,
            tol=p.temp_tol_max or 0.0)
    if i.elevation is not None:
        ok = p.elev_min <= i.elevation <= p.elev_max
        add("elevation", "elev_ok" if ok else "elev_out", v=i.elevation, lo=p.elev_min, hi=p.elev_max)
    if not any(x is not None for x in (i.ph, i.moisture, i.temperature)):
        out.append({"code": "no_sensor", "text": render("no_sensor")})
    return out


def build_estimates(p: CropProfile, i: Inputs, flag: str) -> dict:
    area = i.area_m2
    deficit = p.water_mm_week - RAIN_MM[flag]
    level = 0 if deficit <= 5 else 1 if deficit <= 15 else 2
    if i.moisture is not None:
        if i.moisture > p.moisture_max:
            level = 0
        elif i.moisture < p.moisture_min:
            level = min(2, level + 1)
    tier = ("secukupnya", "sedang", "banyak")[level]
    mm = max(0.0, round(deficit, 1))
    liters = round(mm * area) if area else None
    if tier == "secukupnya":
        water_note = render("water_skip")
    elif mm == 0:  # rain covers the weekly need, but the soil itself is dry
        water_note = render("water_topup")
    elif liters is not None:
        water_note = render("water_add", l=liters)
    else:
        water_note = render("water_add_mm", mm=mm)

    kg = round(p.fertilizer_kg_100m2 * area / 100, 1) if area else None
    f_tier = "ringan" if p.fertilizer_kg_100m2 <= 2 else "sedang" if p.fertilizer_kg_100m2 <= 3.5 else "banyak"
    qty = round(p.seed_per_m2 * area) if area else None
    return {
        "water": {"tier": tier, "mm_per_week": mm, "liters_per_week": liters, "note": water_note},
        "fertilizer": {"tier": f_tier, "kg_total": kg, "applications": 2,
                       "note": render("fert_note", kg=kg) if kg is not None else render("fert_note_nokg")},
        "seed": {"tier": "sesuai_luas", "quantity": qty, "unit": p.seed_unit, "unit_label": UNIT_LABEL[p.seed_unit],
                 "area_m2": area,
                 "note": render("seed_note", area=area) if area else {"id": "Isi luas lahan", "en": "Add plot area"}},
        "planting_note": p.planting_note,
        "basis": {"id": "Perkiraan dari nilai acuan tanaman dan luas lahan.", "en": "Estimated from the crop reference values and plot area."},
    }


def next_monday(d: date) -> date:
    return d + timedelta(days=7 - d.weekday())


def build_window(flag: str, as_of: date, source: str) -> tuple[date, date, dict]:
    start = next_monday(as_of)
    if flag == "lebat":
        start += timedelta(days=7)
    src = {"id": " (nilai bawaan)", "en": " (default value)"} if source == "default" else {"id": "", "en": ""}
    return start, start + timedelta(days=13), render(f"win_{flag}", src=src)


def risk_level(top: RankedCrop, flag: str) -> str:
    pts = sum(1 for k, v in top.factors.items() if v < 0.5)
    pts += {"lebat": 2, "kering": 1, "cukup": 0}[flag]
    pts += 1 if top.score < 65 else 0
    return "rendah" if pts <= 1 else "sedang" if pts <= 3 else "tinggi"


def build_warnings(top: RankedCrop, i: Inputs, flag: str, est: dict) -> list[dict]:
    p, crop = top.profile, _crop(top.profile)

    # Pupuk
    ph_c = classify(i.ph, p.ph_min, p.ph_max, p.ph_tol_max) if i.ph is not None else "ok"
    if flag == "lebat":
        pupuk = ("perhatian", render("w_pupuk_rain"))
    elif ph_c in ("low", "high"):
        pupuk = ("perhatian", render("w_pupuk_ph", v=d1(i.ph), lo=d1(p.ph_min), hi=d1(p.ph_max), crop=crop))
    else:
        kg = est["fertilizer"]["kg_total"]
        extra = {"id": f" ({_num(kg, 'id')} kg untuk lahan Anda)", "en": f" ({_num(kg, 'en')} kg for your plot)"} \
            if kg is not None else {"id": "", "en": ""}
        pupuk = ("aman", render("w_pupuk_ok", kg=extra))

    # Air
    if i.moisture is not None and i.moisture > p.moisture_max:
        air = ("perhatian", render("w_air_high", v=i.moisture, lo=p.moisture_min, hi=p.moisture_max))
    elif i.moisture is not None and i.moisture < p.moisture_min:
        air = ("perhatian", render("w_air_low", v=i.moisture, lo=p.moisture_min, hi=p.moisture_max, crop=crop))
    elif flag == "kering":
        air = ("perhatian", render("w_air_dry"))
    elif flag == "lebat":
        air = ("perhatian", render("w_air_wet"))
    elif i.moisture is None:
        air = ("perhatian", render("w_air_nodata"))
    else:
        air = ("aman", render("w_air_ok", v=i.moisture, crop=crop))

    # Lahan
    if i.elevation is not None and not (p.elev_min <= i.elevation <= p.elev_max):
        lahan = ("perhatian", render("w_lahan_elev", v=i.elevation, lo=p.elev_min, hi=p.elev_max, crop=crop))
    elif i.soil_type and soil_score(i.soil_type, p.soil_textures) < 0.6:
        lahan = ("perhatian", render("w_lahan_soil", soil=_soil(i.soil_type), crop=crop))
    else:
        text = render("w_lahan_ok")
        if i.elevation is None:
            extra = render("w_lahan_noelev")
            text = {l: text[l] + extra[l] for l in text}
        lahan = ("aman", text)

    return [{"category": c, "status": s, "text": t} for c, (s, t) in
            (("pupuk", pupuk), ("air", air), ("lahan", lahan))]


@dataclass
class Built:
    planting_start: date
    planting_end: date
    window_note: dict
    risk_level: str
    estimates: dict
    reasons: list
    warnings: list


def build_recommendation(top: RankedCrop, i: Inputs, flag: str, as_of: date, source: str) -> Built:
    est = build_estimates(top.profile, i, flag)
    start, end, note = build_window(flag, as_of, source)
    return Built(start, end, note, risk_level(top, flag), est, build_reasons(top, i), build_warnings(top, i, flag, est))
