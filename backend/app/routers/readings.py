import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..errors import ApiError
from ..models import SensorReading
from ..config import get_settings
from ..schemas import ReadingCreate, ReadingOut, SimulateOut
from ..simulator import ensure_readings
from .plots import get_plot_or_404

router = APIRouter(prefix="/api", tags=["readings"])


@router.post("/readings", response_model=ReadingOut, status_code=201)
def ingest_reading(payload: ReadingCreate, db: Session = Depends(get_db)):
    """Receive one JSON reading from a sensor device or the simulator."""
    get_plot_or_404(db, payload.plot_id)  # 404 when the plot does not exist
    data = payload.model_dump()
    data["recorded_at"] = data["recorded_at"] or datetime.now(timezone.utc)
    reading = SensorReading(**data)
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading


@router.post("/plots/{plot_id}/readings/simulate", response_model=SimulateOut)
def simulate_readings(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    """Bring the plot's simulated sensor data up to date (there is no IoT hardware yet).

    Adds the 30-minute readings a device would have sent since the last one: 48 hours on first use. Safe to call
    often. With SENSOR_SIMULATION=off it adds nothing and just returns the newest real reading.
    """
    plot = get_plot_or_404(db, plot_id)
    added = ensure_readings(db, plot)
    latest = db.scalars(
        select(SensorReading).where(SensorReading.plot_id == plot_id)
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()).limit(1)
    ).first()
    return SimulateOut(simulation=get_settings().sensor_simulation, added=added, latest=latest)


@router.get("/plots/{plot_id}/readings/latest", response_model=ReadingOut)
def latest_reading(plot_id: uuid.UUID, db: Session = Depends(get_db)):
    get_plot_or_404(db, plot_id)
    reading = db.scalars(
        select(SensorReading)
        .where(SensorReading.plot_id == plot_id)
        .order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc())
        .limit(1)
    ).first()
    if reading is None:
        raise ApiError(404, "This plot has no sensor readings yet.")
    return reading


@router.get("/plots/{plot_id}/readings", response_model=list[ReadingOut])
def reading_history(
    plot_id: uuid.UUID,
    since: datetime | None = None,
    until: datetime | None = None,
    limit: int = Query(200, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    """History for a plot, newest first. Use since and until (ISO 8601) to narrow the range."""
    get_plot_or_404(db, plot_id)
    q = select(SensorReading).where(SensorReading.plot_id == plot_id)
    if since:
        q = q.where(SensorReading.recorded_at >= since)
    if until:
        q = q.where(SensorReading.recorded_at <= until)
    q = q.order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()).limit(limit)
    return db.scalars(q).all()
