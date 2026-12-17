import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Index, Integer, Numeric,
    String, Text, UniqueConstraint, func, text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Plot(Base):
    __tablename__ = "plots"
    __table_args__ = (
        CheckConstraint("latitude between -90 and 90", name="ck_plots_latitude"),
        CheckConstraint("longitude between -180 and 180", name="ck_plots_longitude"),
        CheckConstraint("area_m2 > 0", name="ck_plots_area_positive"),
        CheckConstraint("elevation_mdpl between 0 and 5000", name="ck_plots_elevation"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(String(120))
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    location_text: Mapped[str | None] = mapped_column(String(200))
    village: Mapped[str | None] = mapped_column(String(120))   # Kampung / RW
    landmark: Mapped[str | None] = mapped_column(String(200))  # Patokan
    area_m2: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    elevation_mdpl: Mapped[int | None] = mapped_column(Integer)  # meters above sea level, optional
    previous_crop: Mapped[str | None] = mapped_column(String(80))
    water_source: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)

    # Reserved hook: Increment 3 and 4 (soil image model, crop model, recommendations) can use
    # `id` as the foreign key for their own tables, or store an outside identifier here.
    external_ref: Mapped[str | None] = mapped_column(String(100), index=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class PlotPhoto(Base):
    """One soil photo of a plot. A plot can have many. `photo_key` is the object storage key,
    for example "plots/<plot id>/<photo id>.jpg"; the public URL is built at read time, so it
    can change when the storage backend changes."""

    __tablename__ = "plot_photos"
    __table_args__ = (Index("ix_plot_photos_plot_created", "plot_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    plot_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plots.id", ondelete="CASCADE"), nullable=False
    )
    photo_key: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(50))
    # Reserved hook: Increment 3 (soil image model) can attach its result to this id.
    external_ref: Mapped[str | None] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SensorReading(Base):
    """One timestamped set of sensor values for a plot. Every metric is optional, because a
    device may only measure some of them, but a reading must contain at least one."""

    __tablename__ = "sensor_readings"
    __table_args__ = (
        Index("ix_sensor_readings_plot_recorded", "plot_id", "recorded_at"),
        CheckConstraint("soil_moisture_pct between 0 and 100", name="ck_readings_moisture"),
        CheckConstraint("soil_ph between 0 and 14", name="ck_readings_ph"),
        CheckConstraint("air_humidity_pct between 0 and 100", name="ck_readings_humidity"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    plot_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plots.id", ondelete="CASCADE"), nullable=False
    )
    device_id: Mapped[str | None] = mapped_column(String(80))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    soil_moisture_pct: Mapped[float | None] = mapped_column(Float)
    soil_temperature_c: Mapped[float | None] = mapped_column(Float)
    soil_ph: Mapped[float | None] = mapped_column(Float)
    soil_ec_ms_cm: Mapped[float | None] = mapped_column(Float)  # conductivity, a proxy for nutrients
    air_temperature_c: Mapped[float | None] = mapped_column(Float)
    air_humidity_pct: Mapped[float | None] = mapped_column(Float)
    rainfall_mm: Mapped[float | None] = mapped_column(Float)
    light_lux: Mapped[float | None] = mapped_column(Float)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CropProfile(Base):
    """Seeded agronomy reference for one crop (see app/crop_seed.py). Rule-based reference values."""

    __tablename__ = "crop_profiles"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    key: Mapped[str] = mapped_column(String(40), unique=True)  # kubis, wortel, ...
    name: Mapped[str] = mapped_column(String(80))
    ph_min: Mapped[float] = mapped_column(Float)
    ph_max: Mapped[float] = mapped_column(Float)
    ph_tol_max: Mapped[float | None] = mapped_column(Float)      # highest pH still tolerated
    temp_min: Mapped[float] = mapped_column(Float)
    temp_max: Mapped[float] = mapped_column(Float)
    temp_tol_max: Mapped[float | None] = mapped_column(Float)    # highest temperature still tolerated
    moisture_min: Mapped[float] = mapped_column(Float)
    moisture_max: Mapped[float] = mapped_column(Float)
    elev_min: Mapped[int] = mapped_column(Integer)
    elev_max: Mapped[int] = mapped_column(Integer)
    soil_textures: Mapped[list] = mapped_column(JSONB)           # best first
    water_mm_week: Mapped[float] = mapped_column(Float)          # planning figure
    fertilizer_kg_100m2: Mapped[float] = mapped_column(Float)    # planning figure
    seed_per_m2: Mapped[float] = mapped_column(Float)
    seed_unit: Mapped[str] = mapped_column(String(20))           # bibit | gram | umbi
    planting_note: Mapped[dict] = mapped_column(JSONB)           # {"id": ..., "en": ...}
    is_reference_value: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    source_note: Mapped[dict] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SoilAnalysis(Base):
    """Soil photo analysis of a plot. From the trained photo model (is_sample_data false), or from the
    development sample generator (is_sample_data true)."""

    __tablename__ = "soil_analyses"
    __table_args__ = (Index("ix_soil_analyses_plot_created", "plot_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    plot_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plots.id", ondelete="CASCADE"), nullable=False
    )
    photo_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plot_photos.id", ondelete="SET NULL")
    )
    soil_type: Mapped[str] = mapped_column(String(40))            # aluvial, tanah_hitam, liat, tanah_merah (photo model); lempung... (sample mode)
    confidence_label: Mapped[str] = mapped_column(String(10))     # tinggi | sedang | rendah
    confidence_score: Mapped[float] = mapped_column(Float)        # 0..1
    warna_tanah: Mapped[str] = mapped_column(String(40))
    tekstur: Mapped[str] = mapped_column(String(40))
    tampak_lembap: Mapped[str] = mapped_column(String(40))
    probabilities: Mapped[dict | None] = mapped_column(JSONB)     # {class name: probability} from the photo model
    model_name: Mapped[str | None] = mapped_column(String(80))    # e.g. onnx:soil_model.onnx; null for sample results
    is_sample_data: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CropSuitabilityRun(Base):
    """One scoring of all seeded crops for a plot. `inputs` is a snapshot of the values that were used."""

    __tablename__ = "crop_suitability_runs"
    __table_args__ = (Index("ix_suitability_runs_plot_created", "plot_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    plot_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plots.id", ondelete="CASCADE"), nullable=False
    )
    soil_analysis_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("soil_analyses.id", ondelete="SET NULL")
    )
    reading_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("sensor_readings.id", ondelete="SET NULL"))
    inputs: Mapped[dict] = mapped_column(JSONB)
    factors_used: Mapped[list] = mapped_column(JSONB)             # e.g. ["ph", "temperature", "moisture", "soil"]
    is_sample_data: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CropSuitabilityItem(Base):
    __tablename__ = "crop_suitability_items"
    __table_args__ = (
        UniqueConstraint("run_id", "rank", name="uq_suitability_items_run_rank"),
        CheckConstraint("score between 0 and 100", name="ck_suitability_items_score"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("crop_suitability_runs.id", ondelete="CASCADE"), nullable=False
    )
    crop_profile_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("crop_profiles.id", ondelete="SET NULL")
    )
    crop_key: Mapped[str] = mapped_column(String(40))
    crop_name: Mapped[str] = mapped_column(String(80))
    rank: Mapped[int] = mapped_column(Integer)
    score: Mapped[int] = mapped_column(Integer)                   # 0..100
    tier: Mapped[str] = mapped_column(String(20))                 # sangat_cocok | cocok | cukup | kurang_cocok
    factor_scores: Mapped[dict] = mapped_column(JSONB)            # per factor, 0..1


class Recommendation(Base):
    """Planting recommendation built from a suitability run. All texts are template generated."""

    __tablename__ = "recommendations"
    __table_args__ = (Index("ix_recommendations_plot_created", "plot_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    plot_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plots.id", ondelete="CASCADE"), nullable=False
    )
    suitability_run_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("crop_suitability_runs.id", ondelete="CASCADE"), nullable=False
    )
    top_crop_key: Mapped[str] = mapped_column(String(40))
    top_crop_name: Mapped[str] = mapped_column(String(80))
    top_score: Mapped[int] = mapped_column(Integer)
    planting_start: Mapped[date] = mapped_column(Date)
    planting_end: Mapped[date] = mapped_column(Date)
    window_note: Mapped[dict] = mapped_column(JSONB)              # {"id": ..., "en": ...}
    risk_level: Mapped[str] = mapped_column(String(10))           # rendah | sedang | tinggi
    rainfall_flag: Mapped[str] = mapped_column(String(10))        # kering | cukup | lebat
    estimates: Mapped[dict] = mapped_column(JSONB)                # water / fertilizer / seed, scaled to area
    reasons: Mapped[list] = mapped_column(JSONB)                  # bullet texts
    warnings: Mapped[list] = mapped_column(JSONB)                 # pupuk / air / lahan items
    is_sample_data: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
