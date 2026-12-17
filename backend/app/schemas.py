import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

WaterSource = Literal["irigasi", "mata_air", "sumur", "hujan"]


class PlotCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=120)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_text: str | None = Field(default=None, max_length=200)
    village: str | None = Field(default=None, max_length=120)
    landmark: str | None = Field(default=None, max_length=200)
    area_m2: float | None = Field(default=None, gt=0, le=10_000_000)
    elevation_mdpl: int | None = Field(default=None, ge=0, le=5000)  # meters above sea level
    previous_crop: str | None = Field(default=None, max_length=80)
    water_source: WaterSource | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def _coordinates_together(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude and longitude must be given together.")
        return self


class PlotUpdate(BaseModel):
    """Partial update: only the fields that are sent are changed. Send null to clear an optional field."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=120)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_text: str | None = Field(default=None, max_length=200)
    village: str | None = Field(default=None, max_length=120)
    landmark: str | None = Field(default=None, max_length=200)
    area_m2: float | None = Field(default=None, gt=0, le=10_000_000)
    elevation_mdpl: int | None = Field(default=None, ge=0, le=5000)
    previous_crop: str | None = Field(default=None, max_length=80)
    water_source: WaterSource | None = None
    notes: str | None = Field(default=None, max_length=2000)


class ReadingSummary(BaseModel):
    """The newest sensor reading of a plot, for the plot picker (screen 7)."""
    recorded_at: datetime
    soil_moisture_pct: float | None
    soil_temperature_c: float | None
    soil_ph: float | None
    is_simulated: bool  # device_id starts with "sim-"


class RecommendationSummary(BaseModel):
    """The newest recommendation of a plot, for the advice picker (screen 10)."""
    top_crop_key: str
    top_score: int
    top_tier: str
    planting_start: date
    risk_level: str
    warning_count: int  # warnings whose status is "perhatian"


class PlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    latitude: float | None
    longitude: float | None
    location_text: str | None
    village: str | None
    landmark: str | None
    area_m2: float | None
    elevation_mdpl: int | None
    previous_crop: str | None
    water_source: str | None
    notes: str | None
    photo_url: str | None = None  # newest photo, for list cards
    photo_count: int = 0
    latest_moisture_pct: float | None = None  # newest soil moisture reading, for list cards
    latest_reading: ReadingSummary | None = None
    latest_recommendation: RecommendationSummary | None = None
    external_ref: str | None
    created_at: datetime
    updated_at: datetime


class PhotoOut(BaseModel):
    id: uuid.UUID
    plot_id: uuid.UUID
    url: str
    content_type: str
    external_ref: str | None = None
    created_at: datetime


METRICS = (
    "soil_moisture_pct",
    "soil_temperature_c",
    "soil_ph",
    "soil_ec_ms_cm",
    "air_temperature_c",
    "air_humidity_pct",
    "rainfall_mm",
    "light_lux",
)


class ReadingCreate(BaseModel):
    plot_id: uuid.UUID
    device_id: str | None = Field(default=None, max_length=80)
    recorded_at: datetime | None = None  # defaults to the server time when omitted

    soil_moisture_pct: float | None = Field(default=None, ge=0, le=100)
    soil_temperature_c: float | None = Field(default=None, ge=-20, le=80)
    soil_ph: float | None = Field(default=None, ge=0, le=14)
    soil_ec_ms_cm: float | None = Field(default=None, ge=0, le=20)
    air_temperature_c: float | None = Field(default=None, ge=-30, le=60)
    air_humidity_pct: float | None = Field(default=None, ge=0, le=100)
    rainfall_mm: float | None = Field(default=None, ge=0, le=500)
    light_lux: float | None = Field(default=None, ge=0, le=200_000)

    @model_validator(mode="after")
    def _check(self):
        if all(getattr(self, m) is None for m in METRICS):
            raise ValueError("A reading needs at least one sensor value.")
        if self.recorded_at is not None:
            if self.recorded_at.tzinfo is None:
                self.recorded_at = self.recorded_at.replace(tzinfo=timezone.utc)
            if self.recorded_at > datetime.now(timezone.utc).replace(microsecond=0) + timedelta(minutes=5):
                raise ValueError("recorded_at is in the future.")
        return self


class ReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    plot_id: uuid.UUID
    device_id: str | None
    recorded_at: datetime
    soil_moisture_pct: float | None
    soil_temperature_c: float | None
    soil_ph: float | None
    soil_ec_ms_cm: float | None
    air_temperature_c: float | None
    air_humidity_pct: float | None
    rainfall_mm: float | None
    light_lux: float | None


class SimulateOut(BaseModel):
    simulation: str                  # "on" or "off" (SENSOR_SIMULATION)
    added: int                       # readings created by this call
    latest: ReadingOut | None


# ------------------------------------------------------------------ Increment 3 and 4
Text = dict[str, str]  # {"id": "...", "en": "..."}


class CropProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    key: str
    name: str
    ph_min: float
    ph_max: float
    ph_tol_max: float | None
    temp_min: float
    temp_max: float
    temp_tol_max: float | None
    moisture_min: float
    moisture_max: float
    elev_min: int
    elev_max: int
    soil_textures: list[str]
    water_mm_week: float
    fertilizer_kg_100m2: float
    seed_per_m2: float
    seed_unit: str
    planting_note: Text
    is_reference_value: bool
    source_note: Text


class SoilAnalysisOut(BaseModel):
    id: uuid.UUID
    plot_id: uuid.UUID
    photo_id: uuid.UUID | None
    photo_url: str | None
    soil_type: str
    confidence_label: str
    confidence_score: float
    warna_tanah: str
    tekstur: str
    tampak_lembap: str
    probabilities: dict[str, float] | None = None
    model_name: str | None = None
    is_sample_data: bool
    created_at: datetime


class SuitabilityItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    rank: int
    crop_key: str
    crop_name: str
    score: int
    tier: str
    factor_scores: dict[str, float]


class SuitabilityOut(BaseModel):
    id: uuid.UUID
    plot_id: uuid.UUID
    soil_analysis_id: uuid.UUID | None
    inputs: dict[str, Any]
    factors_used: list[str]
    is_sample_data: bool
    created_at: datetime
    items: list[SuitabilityItemOut]


class RecommendationRequest(BaseModel):
    """Optional payload. `rainfall` is a flag, not a forecast; when omitted the DEFAULT_RAINFALL setting is used."""

    rainfall: Literal["kering", "cukup", "lebat"] | None = None
    as_of: date | None = None  # the "today" used for the planting window; defaults to today in Jakarta


class RecommendationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plot_id: uuid.UUID
    suitability_run_id: uuid.UUID
    top_crop_key: str
    top_crop_name: str
    top_score: int
    top_tier: str = ""
    planting_start: date
    planting_end: date
    window_note: Text
    risk_level: str
    rainfall_flag: str
    estimates: dict[str, Any]
    reasons: list[dict[str, Any]]
    warnings: list[dict[str, Any]]
    is_sample_data: bool
    created_at: datetime
