"""Soil photo analysis and crop suitability (Increment 3). Rule-based, always is_sample_data = true."""
import logging
import uuid

from fastapi import APIRouter, Depends
from PIL import UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..errors import ApiError
from ..models import (
    CropProfile, CropSuitabilityItem, CropSuitabilityRun, PlotPhoto, SensorReading, SoilAnalysis,
)
from ..schemas import CropProfileOut, SoilAnalysisOut, SuitabilityOut
from ..scoring import (
    confidence_label, derive_soil_analysis, inputs_from, moisture_label, rank_crops, soil_from_model_label, tier_for, traits_for,
)
from ..crop_model import CLASS_NAMES_ID, CLASS_TO_CROP_KEY, CropModelUnavailable, get_crop_model
from ..simulator import ensure_readings
from ..soil_model import ModelUnavailable, get_soil_model
from ..storage import get_storage
from .plots import get_plot_or_404

router = APIRouter(prefix="/api", tags=["analysis"])
log = logging.getLogger("siap.analysis")


def latest_reading_row(db: Session, plot_id: uuid.UUID) -> SensorReading | None:
    return db.scalars(
        select(SensorReading).where(SensorReading.plot_id == plot_id)
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()).limit(1)
    ).first()


def latest_analysis_row(db: Session, plot_id: uuid.UUID) -> SoilAnalysis | None:
    return db.scalars(
        select(SoilAnalysis).where(SoilAnalysis.plot_id == plot_id)
        .order_by(SoilAnalysis.created_at.desc(), SoilAnalysis.id.desc()).limit(1)
    ).first()


def analysis_out(db: Session, a: SoilAnalysis) -> SoilAnalysisOut:
    photo = db.get(PlotPhoto, a.photo_id) if a.photo_id else None
    return SoilAnalysisOut(
        id=a.id, plot_id=a.plot_id, photo_id=a.photo_id,
        photo_url=get_storage().url(photo.photo_key) if photo else None,
        soil_type=a.soil_type, confidence_label=a.confidence_label, confidence_score=a.confidence_score,
        warna_tanah=a.warna_tanah, tekstur=a.tekstur, tampak_lembap=a.tampak_lembap,
        probabilities=a.probabilities, model_name=a.model_name,
        is_sample_data=a.is_sample_data, created_at=a.created_at,
    )


def suitability_out(db: Session, run: CropSuitabilityRun) -> SuitabilityOut:
    items = db.scalars(
        select(CropSuitabilityItem).where(CropSuitabilityItem.run_id == run.id).order_by(CropSuitabilityItem.rank)
    ).all()
    return SuitabilityOut(
        id=run.id, plot_id=run.plot_id, soil_analysis_id=run.soil_analysis_id, inputs=run.inputs,
        factors_used=run.factors_used, is_sample_data=run.is_sample_data, created_at=run.created_at,
        items=list(items),
    )


@router.get("/crops", response_model=list[CropProfileOut])
def list_crops(db: Session = Depends(get_db)):
    """The seeded crop reference table (rule-based reference values)."""
    return db.scalars(select(CropProfile).order_by(CropProfile.name)).all()


def _classify(photo: PlotPhoto, reading: SensorReading | None) -> dict:
    """Run the trained photo model on the stored photo and return the SoilAnalysis column values."""
    try:
        data = get_storage().get(photo.photo_key)
    except Exception:
        log.exception("Could not read photo %s from storage", photo.photo_key)
        raise ApiError(502, "The photo could not be read from storage. Please try again.", code="storage_failed")
    try:
        pred = get_soil_model().predict(data)
    except ModelUnavailable as exc:
        log.error("Soil model unavailable: %s", exc)
        raise ApiError(503, "The soil photo model is not available on the server.", code="model_unavailable")
    except (UnidentifiedImageError, OSError):
        raise ApiError(422, "The photo could not be opened as an image.", code="photo_invalid")
    soil = soil_from_model_label(pred.label)
    color, texture = traits_for(soil)
    return dict(
        soil_type=soil, confidence_score=round(pred.score, 4), confidence_label=confidence_label(pred.score),
        warna_tanah=color, tekstur=texture,
        # The model sees colour and texture only. How wet the soil is comes from the sensor, if there is one.
        tampak_lembap=moisture_label(reading.soil_moisture_pct, 0) if reading and reading.soil_moisture_pct is not None else "tidak_diketahui",
        probabilities=pred.probabilities, model_name=pred.model_name, is_sample_data=False,
    )


@router.post("/plots/{plot_id}/soil-analysis", response_model=SoilAnalysisOut, status_code=201)
def run_soil_analysis(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    """Analyse the newest soil photo of the plot with the trained photo model (4 soil classes)."""
    get_plot_or_404(db, plot_id)
    photo = db.scalars(
        select(PlotPhoto).where(PlotPhoto.plot_id == plot_id)
        .order_by(PlotPhoto.created_at.desc(), PlotPhoto.id.desc()).limit(1)
    ).first()
    if photo is None:
        raise ApiError(409, "Add a soil photo to this plot first.", code="photo_required")
    reading = latest_reading_row(db, plot_id)
    if get_settings().soil_analysis_mode == "sample":  # development only: no AI, marked as sample data
        r = derive_soil_analysis(plot_id, photo.photo_key.rsplit("/", 1)[-1], reading.soil_moisture_pct if reading else None)
        values = dict(
            soil_type=r.soil_type, confidence_label=r.confidence_label, confidence_score=r.confidence_score,
            warna_tanah=r.warna_tanah, tekstur=r.tekstur, tampak_lembap=r.tampak_lembap, is_sample_data=True,
        )
    else:
        values = _classify(photo, reading)
    row = SoilAnalysis(plot_id=plot_id, photo_id=photo.id, **values)
    db.add(row)
    db.commit()
    db.refresh(row)
    return analysis_out(db, row)


@router.get("/plots/{plot_id}/soil-analysis/latest", response_model=SoilAnalysisOut)
def latest_soil_analysis(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    get_plot_or_404(db, plot_id)
    row = latest_analysis_row(db, plot_id)
    if row is None:
        raise ApiError(404, "This plot has no soil analysis yet.", code="analysis_not_found")
    return analysis_out(db, row)


@router.post("/plots/{plot_id}/suitability", response_model=SuitabilityOut, status_code=201)
def run_suitability(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    """Score and rank every seeded crop for the plot, using its latest soil analysis, sensor values and elevation."""
    plot = get_plot_or_404(db, plot_id)
    profiles = list(db.scalars(select(CropProfile)).all())
    if not profiles:
        raise ApiError(409, "The crop table is empty. Run: python scripts/seed_crop_profiles.py", code="crop_profiles_empty")
    analysis = latest_analysis_row(db, plot_id)
    ensure_readings(db, plot)  # keep the simulated sensor data current (no-op with real devices)
    reading = latest_reading_row(db, plot_id)
    inputs = inputs_from(reading, analysis.soil_type if analysis else None, plot.elevation_mdpl, plot.area_m2)
    used = inputs.factors_used()
    if not used:
        raise ApiError(409, "There is nothing to score yet. Add sensor data, a soil analysis or the plot elevation.", code="no_inputs")

    ranked = rank_crops(profiles, inputs)
    model_info = _crop_model_blend(reading, ranked)
    if model_info["used"]:
        used = used + ["model"]
    snapshot = inputs.as_dict()
    snapshot["model"] = model_info  # shown on the crop match screen; stored with the run, so no extra table
    run = CropSuitabilityRun(
        plot_id=plot_id, soil_analysis_id=analysis.id if analysis else None, reading_id=reading.id if reading else None,
        inputs=snapshot, factors_used=used, is_sample_data=True,
    )
    db.add(run)
    db.flush()
    for rank, r in enumerate(ranked, start=1):
        db.add(CropSuitabilityItem(
            run_id=run.id, crop_profile_id=r.profile.id, crop_key=r.profile.key, crop_name=r.profile.name,
            rank=rank, score=r.score, tier=r.tier, factor_scores=r.factors,
        ))
    db.commit()
    db.refresh(run)
    return suitability_out(db, run)


def _crop_model_blend(reading: SensorReading | None, ranked: list) -> dict:
    """Blend the Colab crop model into the rule-based ranking (in place) and describe what happened.

    Final score = (1 - w) x rule score + w x model score, where the model score of a crop is its probability
    divided by the highest probability among all 15 crops the model knows. The model needs air temperature, air
    humidity and soil pH from the sensor; without them (or if it cannot load) the rule-based ranking stands alone.
    """
    cfg = get_settings()
    info = {"used": False, "reason": None, "weight": cfg.crop_model_weight, "inputs": None, "rainfall_assumed_mm": cfg.crop_model_rainfall_mm,
            "per_crop": {}, "top": []}
    if cfg.crop_model_mode != "on":
        info["reason"] = "off"
        return info
    if reading is None or reading.air_temperature_c is None or reading.air_humidity_pct is None or reading.soil_ph is None:
        info["reason"] = "missing_inputs"
        return info
    try:
        model = get_crop_model()
    except CropModelUnavailable as exc:
        log.error("Crop model unavailable: %s", exc)
        info["reason"] = "unavailable"
        return info
    pred = model.predict(reading.air_temperature_c, reading.air_humidity_pct, reading.soil_ph, cfg.crop_model_rainfall_mm)
    info["inputs"] = {k.lower(): v for k, v in pred.inputs.items()}
    if not model.in_range(pred.inputs):
        info["reason"] = "out_of_range"
        return info
    top_p = max(pred.probabilities.values()) or 1.0
    w = min(max(cfg.crop_model_weight, 0.0), 1.0)
    for r in ranked:
        cls = next((c for c, k in CLASS_TO_CROP_KEY.items() if k == r.profile.key), None)
        p = pred.probabilities.get(cls, 0.0) if cls else 0.0
        rel = p / top_p
        info["per_crop"][r.profile.key] = {"probability": p, "model_score": round(100 * rel), "rule_score": r.score}
        r.score = round((1 - w) * r.score + w * 100 * rel)
        r.tier = tier_for(r.score)
    ranked.sort(key=lambda r: (-r.score, r.profile.name))
    best = sorted(pred.probabilities.items(), key=lambda kv: -kv[1])[:5]
    info["top"] = [{"class": c, "name_id": CLASS_NAMES_ID.get(c, c), "probability": p,
                    "crop_key": CLASS_TO_CROP_KEY.get(c)} for c, p in best]
    info["used"] = True
    return info


@router.get("/plots/{plot_id}/suitability/latest", response_model=SuitabilityOut)
def latest_suitability(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    get_plot_or_404(db, plot_id)
    run = db.scalars(
        select(CropSuitabilityRun).where(CropSuitabilityRun.plot_id == plot_id)
        .order_by(CropSuitabilityRun.created_at.desc(), CropSuitabilityRun.id.desc()).limit(1)
    ).first()
    if run is None:
        raise ApiError(404, "This plot has no crop suitability result yet.", code="suitability_not_found")
    return suitability_out(db, run)
