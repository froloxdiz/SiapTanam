import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from pydantic import ValidationError
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..errors import ApiError
from ..images import ValidImage, read_valid_image
from ..models import CropSuitabilityRun, Plot, PlotPhoto, Recommendation, SensorReading, SoilAnalysis
from ..schemas import PhotoOut, PlotCreate, PlotOut, PlotUpdate, ReadingSummary, RecommendationSummary
from ..scoring import tier_for
from ..simulator import ensure_readings
from ..storage import get_storage

router = APIRouter(prefix="/api/plots", tags=["plots"])
log = logging.getLogger("siap.plots")


def photo_out(photo: PlotPhoto) -> PhotoOut:
    return PhotoOut(
        id=photo.id,
        plot_id=photo.plot_id,
        url=get_storage().url(photo.photo_key),
        content_type=photo.content_type,
        external_ref=photo.external_ref,
        created_at=photo.created_at,
    )


def plots_out(db: Session, plots: list[Plot]) -> list[PlotOut]:
    """Build PlotOut objects with the photo count, the newest photo, the newest reading and the newest
    recommendation, using four queries in total whatever the number of plots."""
    if not plots:
        return []
    ids = [p.id for p in plots]
    counts = dict(
        db.execute(select(PlotPhoto.plot_id, func.count()).where(PlotPhoto.plot_id.in_(ids)).group_by(PlotPhoto.plot_id)).all()
    )
    newest = {}
    for ph in db.scalars(
        select(PlotPhoto).where(PlotPhoto.plot_id.in_(ids)).order_by(PlotPhoto.created_at.asc(), PlotPhoto.id.asc())
    ):
        newest[ph.plot_id] = ph  # later rows overwrite earlier ones, so the newest stays
    latest = {}
    for r in db.scalars(
        select(SensorReading).where(SensorReading.plot_id.in_(ids)).distinct(SensorReading.plot_id)
        .order_by(SensorReading.plot_id, SensorReading.recorded_at.desc(), SensorReading.id.desc())
    ):
        latest[r.plot_id] = r
    recs = {}
    for rec in db.scalars(
        select(Recommendation).where(Recommendation.plot_id.in_(ids)).distinct(Recommendation.plot_id)
        .order_by(Recommendation.plot_id, Recommendation.created_at.desc(), Recommendation.id.desc())
    ):
        recs[rec.plot_id] = rec
    out = []
    for p in plots:
        o = PlotOut.model_validate(p)
        o.photo_count = counts.get(p.id, 0)
        if (r := latest.get(p.id)) is not None:
            o.latest_moisture_pct = r.soil_moisture_pct
            o.latest_reading = ReadingSummary(
                recorded_at=r.recorded_at,
                soil_moisture_pct=r.soil_moisture_pct,
                soil_temperature_c=r.soil_temperature_c,
                soil_ph=r.soil_ph,
                is_simulated=(r.device_id or "").startswith("sim-"),
            )
        if (rec := recs.get(p.id)) is not None:
            o.latest_recommendation = RecommendationSummary(
                top_crop_key=rec.top_crop_key,
                top_score=rec.top_score,
                top_tier=tier_for(rec.top_score),
                planting_start=rec.planting_start,
                risk_level=rec.risk_level,
                warning_count=sum(1 for w in rec.warnings or [] if w.get("status") == "perhatian"),
            )
        if p.id in newest:
            o.photo_url = get_storage().url(newest[p.id].photo_key)
        out.append(o)
    return out


def get_plot_or_404(db: Session, plot_id: uuid.UUID) -> Plot:
    plot = db.get(Plot, plot_id)
    if plot is None:
        raise ApiError(404, "Plot not found.", code="plot_not_found")
    return plot


def _blank_to_none(value: str | None) -> str | None:
    return value if value not in (None, "") else None


def _store_photo(db: Session, plot_id: uuid.UUID, image: ValidImage) -> tuple[PlotPhoto, str]:
    """Write the file to object storage and add a PlotPhoto row (not committed yet)."""
    photo_id = uuid.uuid4()
    key = f"plots/{plot_id}/{photo_id}.{image.extension}"
    try:
        get_storage().put(key, image.data, image.content_type)
    except Exception:
        raise ApiError(502, "The photo could not be saved to storage. Please try again.", code="storage_failed")
    photo = PlotPhoto(id=photo_id, plot_id=plot_id, photo_key=key, content_type=image.content_type)
    db.add(photo)
    return photo, key


@router.post("", response_model=PlotOut, status_code=201)
async def create_plot(
    name: Annotated[str, Form()],
    latitude: Annotated[str | None, Form()] = None,
    longitude: Annotated[str | None, Form()] = None,
    location_text: Annotated[str | None, Form()] = None,
    village: Annotated[str | None, Form()] = None,
    landmark: Annotated[str | None, Form()] = None,
    area_m2: Annotated[str | None, Form()] = None,
    elevation_mdpl: Annotated[str | None, Form()] = None,
    previous_crop: Annotated[str | None, Form()] = None,
    water_source: Annotated[str | None, Form()] = None,
    notes: Annotated[str | None, Form()] = None,
    photo: Annotated[UploadFile | None, File()] = None,
    db: Session = Depends(get_db),
):
    """Create a plot from a multipart form. The photo is optional; more can be added later."""
    try:
        data = PlotCreate(
            name=name,
            latitude=_blank_to_none(latitude),
            longitude=_blank_to_none(longitude),
            location_text=_blank_to_none(location_text),
            village=_blank_to_none(village),
            landmark=_blank_to_none(landmark),
            area_m2=_blank_to_none(area_m2),
            elevation_mdpl=_blank_to_none(elevation_mdpl),
            previous_crop=_blank_to_none(previous_crop),
            water_source=_blank_to_none(water_source),
            notes=_blank_to_none(notes),
        )
    except ValidationError as exc:
        errors = [
            {"field": ".".join(str(p) for p in e["loc"]) or "form", "message": e["msg"].removeprefix("Value error, ")}
            for e in exc.errors()
        ]
        raise ApiError(422, "The request is not valid.", errors, "invalid_request")

    plot = Plot(**data.model_dump())
    plot.id = uuid.uuid4()

    stored_key = None
    if photo is not None and photo.filename:
        s = get_settings()
        image = await read_valid_image(photo, s.max_upload_bytes, s.image_types)
        db.add(plot)
        db.flush()  # the plot row must exist before the photo row that points to it
        _, stored_key = _store_photo(db, plot.id, image)
    else:
        db.add(plot)

    try:
        db.commit()
    except Exception:
        db.rollback()
        if stored_key:
            get_storage().delete(stored_key)  # do not leave an orphan file behind
        raise
    db.refresh(plot)
    ensure_readings(db, plot)  # no IoT hardware yet: give the new plot its first sensor values straight away
    return plots_out(db, [plot])[0]


@router.get("", response_model=list[PlotOut])
def list_plots(db: Session = Depends(get_db)):
    plots = db.scalars(select(Plot).order_by(Plot.created_at.desc())).all()
    return plots_out(db, list(plots))


@router.get("/{plot_id}", response_model=PlotOut)
def get_plot(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    return plots_out(db, [get_plot_or_404(db, plot_id)])[0]


@router.patch("/{plot_id}", response_model=PlotOut)
def update_plot(plot_id: uuid.UUID, payload: PlotUpdate, db: Session = Depends(get_db)):
    """Change some fields of a plot (JSON body). Only the fields you send are touched."""
    plot = get_plot_or_404(db, plot_id)
    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes and not changes["name"]:
        raise ApiError(422, "The name cannot be empty.", [{"field": "name", "message": "The name cannot be empty."}], "invalid_request")
    lat = changes.get("latitude", plot.latitude)
    lon = changes.get("longitude", plot.longitude)
    if (lat is None) != (lon is None):
        raise ApiError(422, "Latitude and longitude must be given together.",
                       [{"field": "latitude", "message": "Latitude and longitude must be given together."}], "invalid_request")
    for k, v in changes.items():
        setattr(plot, k, v)
    db.commit()
    db.refresh(plot)
    return plots_out(db, [plot])[0]


@router.delete("/{plot_id}", status_code=204)
def delete_plot(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    """Delete a plot with everything recorded for it.

    Photos, sensor readings, soil analyses, crop suitability runs and recommendations go with it through
    ON DELETE CASCADE in the database. The photo files are removed from storage after the commit.
    """
    plot = get_plot_or_404(db, plot_id)
    keys = list(db.scalars(select(PlotPhoto.photo_key).where(PlotPhoto.plot_id == plot_id)))
    db.delete(plot)
    db.commit()
    for key in keys:
        try:
            get_storage().delete(key)
        except Exception:  # the rows are already gone; a leftover file is harmless, so do not fail the request
            log.exception("Plot deleted but the file %s could not be removed from storage", key)
    return Response(status_code=204)


@router.post("/{plot_id}/photos", response_model=PhotoOut, status_code=201)
async def add_photo(plot_id: uuid.UUID, photo: Annotated[UploadFile, File()], db: Session = Depends(get_db)):
    """Add one more soil photo to an existing plot (multipart field `photo`)."""
    get_plot_or_404(db, plot_id)
    s = get_settings()
    image = await read_valid_image(photo, s.max_upload_bytes, s.image_types)
    row, key = _store_photo(db, plot_id, image)
    try:
        db.commit()
    except Exception:
        db.rollback()
        get_storage().delete(key)
        raise
    db.refresh(row)
    return photo_out(row)


@router.get("/{plot_id}/photos", response_model=list[PhotoOut])
def list_photos(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    """All photos of a plot, newest first."""
    get_plot_or_404(db, plot_id)
    rows = db.scalars(
        select(PlotPhoto).where(PlotPhoto.plot_id == plot_id).order_by(PlotPhoto.created_at.desc(), PlotPhoto.id.desc())
    ).all()
    return [photo_out(r) for r in rows]


@router.delete("/{plot_id}/photos/{photo_id}", status_code=204)
def delete_photo(plot_id: uuid.UUID, photo_id: uuid.UUID, db: Session = Depends(get_db)):
    """Delete one soil photo of a plot.

    The soil analysis made from this photo is deleted too, together with the crop suitability results and
    recommendations that were built on it, because they describe a photo that no longer exists. The file is
    removed from storage after the database change has been saved.
    """
    get_plot_or_404(db, plot_id)
    photo = db.get(PlotPhoto, photo_id)
    if photo is None or photo.plot_id != plot_id:
        raise ApiError(404, "Photo not found.", code="photo_not_found")
    key = photo.photo_key
    analysis_ids = list(db.scalars(select(SoilAnalysis.id).where(SoilAnalysis.photo_id == photo_id)))
    if analysis_ids:
        # Deleting a run also removes its items and recommendations (ON DELETE CASCADE in the database).
        db.execute(delete(CropSuitabilityRun).where(CropSuitabilityRun.soil_analysis_id.in_(analysis_ids)))
        db.execute(delete(SoilAnalysis).where(SoilAnalysis.id.in_(analysis_ids)))
    db.execute(delete(PlotPhoto).where(PlotPhoto.id == photo_id))
    db.commit()
    try:
        get_storage().delete(key)
    except Exception:  # the row is already gone; a leftover file is harmless, so do not fail the request
        log.exception("Photo row deleted but the file %s could not be removed from storage", key)
    return Response(status_code=204)
