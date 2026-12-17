"""Planting recommendation (Increment 4): deterministic rules and templates, always is_sample_data = true."""
import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Body, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..errors import ApiError
from ..models import CropProfile, CropSuitabilityItem, CropSuitabilityRun, Recommendation
from ..recommend import RAINFALL_FLAGS, build_recommendation
from ..schemas import RecommendationOut, RecommendationRequest
from ..scoring import Inputs, RankedCrop, tier_for
from .plots import get_plot_or_404

router = APIRouter(prefix="/api/plots", tags=["recommendations"])


def _today_jakarta() -> date:
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo("Asia/Jakarta")).date()
    except Exception:  # no tz database installed
        return datetime.now(timezone.utc).date()


def rec_out(r: Recommendation) -> RecommendationOut:
    out = RecommendationOut.model_validate(r)
    out.top_tier = tier_for(r.top_score)
    return out


@router.post("/{plot_id}/recommendations", response_model=RecommendationOut, status_code=201)
def create_recommendation(
    plot_id: uuid.UUID,
    payload: RecommendationRequest | None = Body(default=None),
    db: Session = Depends(get_db),
):
    """Build a planting recommendation from the plot's latest crop suitability run."""
    get_plot_or_404(db, plot_id)
    payload = payload or RecommendationRequest()
    run = db.scalars(
        select(CropSuitabilityRun).where(CropSuitabilityRun.plot_id == plot_id)
        .order_by(CropSuitabilityRun.created_at.desc(), CropSuitabilityRun.id.desc()).limit(1)
    ).first()
    if run is None:
        raise ApiError(409, "Run the crop suitability first.", code="suitability_required")
    item = db.scalars(select(CropSuitabilityItem).where(CropSuitabilityItem.run_id == run.id, CropSuitabilityItem.rank == 1)).first()
    profile = (db.get(CropProfile, item.crop_profile_id) if item and item.crop_profile_id else None) or (
        db.scalars(select(CropProfile).where(CropProfile.key == item.crop_key)).first() if item else None
    )
    if item is None or profile is None:
        raise ApiError(409, "The crop table changed. Run the crop suitability again.", code="suitability_required")

    flag = payload.rainfall or get_settings().default_rainfall
    if flag not in RAINFALL_FLAGS:
        flag = "cukup"
    source = "payload" if payload.rainfall else "default"

    d = run.inputs
    inputs = Inputs(
        ph=d.get("ph"), temperature=d.get("temperature_c"), temperature_source=d.get("temperature_source"),
        moisture=d.get("moisture_pct"), soil_type=d.get("soil_type"), elevation=d.get("elevation_mdpl"),
        area_m2=d.get("area_m2"),
    )
    top = RankedCrop(profile, item.score, item.tier, item.factor_scores)
    built = build_recommendation(top, inputs, flag, payload.as_of or _today_jakarta(), source)

    row = Recommendation(
        plot_id=plot_id, suitability_run_id=run.id, top_crop_key=profile.key, top_crop_name=profile.name,
        top_score=item.score, planting_start=built.planting_start, planting_end=built.planting_end,
        window_note=built.window_note, risk_level=built.risk_level, rainfall_flag=flag,
        estimates=built.estimates, reasons=built.reasons, warnings=built.warnings, is_sample_data=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return rec_out(row)


@router.get("/{plot_id}/recommendations/latest", response_model=RecommendationOut)
def latest_recommendation(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    get_plot_or_404(db, plot_id)
    row = db.scalars(
        select(Recommendation).where(Recommendation.plot_id == plot_id)
        .order_by(Recommendation.created_at.desc(), Recommendation.id.desc()).limit(1)
    ).first()
    if row is None:
        raise ApiError(404, "This plot has no recommendation yet.", code="recommendation_not_found")
    return rec_out(row)
