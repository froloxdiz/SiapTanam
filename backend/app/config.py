"""Application settings, read from environment variables or the project .env file."""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=PROJECT_ROOT / ".env", extra="ignore")

    database_url: str = "postgresql+psycopg://siap:siap@localhost:5432/siap_tanam"
    allowed_origins: str = "http://localhost:5173"

    # Rainfall flag used by recommendations when the request does not give one: kering | cukup | lebat
    default_rainfall: str = "cukup"

    # Soil photo analysis. "model" runs the trained Keras/ONNX classifier in models/.
    # "sample" is the old rule-based demo (no AI); it is only for development and every result is marked as sample data.
    soil_analysis_mode: str = "model"  # model | sample
    soil_model_dir: str = str(PROJECT_ROOT / "models")
    soil_model_backend: str = "auto"  # auto | onnx | keras

    # No IoT hardware yet: "on" makes the server create varied simulated sensor readings for every plot (see simulator.py).
    # Set to "off" when real devices post to /api/readings.
    sensor_simulation: str = "on"  # on | off

    # Crop classifier (models/crop_model.joblib), blended with the rule-based score. off = rules only.
    crop_model_mode: str = "on"  # on | off
    crop_model_weight: float = 0.3  # share of the final score that comes from the model, 0..1
    # The dataset's rainfall unit is not documented. We assume mm per year and use one local figure for every plot.
    crop_model_rainfall_mm: float = 2000.0

    # Photo upload limits
    max_upload_mb: int = 5
    allowed_image_types: str = "image/jpeg,image/png,image/webp"

    # Object storage. "auto" uses S3 when S3_BUCKET is set, otherwise local disk.
    storage_backend: str = "auto"  # auto | local | s3
    local_media_dir: str = str(PROJECT_ROOT / "media")
    s3_endpoint_url: str | None = None  # set for MinIO, Cloudflare R2, etc.
    s3_bucket: str | None = None
    s3_region: str = "ap-southeast-3"
    s3_access_key_id: str | None = None
    s3_secret_access_key: str | None = None
    s3_public_base_url: str | None = None  # if the bucket is public; else presigned URLs
    s3_presign_expires: int = 3600

    @field_validator(
        "s3_endpoint_url", "s3_bucket", "s3_access_key_id", "s3_secret_access_key", "s3_public_base_url",
        mode="before",
    )
    @classmethod
    def _empty_is_none(cls, v):
        # An empty line in .env (KEY=) should mean "not set", not an empty string.
        return None if isinstance(v, str) and not v.strip() else v

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def image_types(self) -> set[str]:
        return {t.strip() for t in self.allowed_image_types.split(",") if t.strip()}

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
