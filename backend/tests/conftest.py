"""Tests run against a separate Postgres database and a temporary media folder."""
import os
import tempfile
from io import BytesIO

_tmp_media = tempfile.mkdtemp(prefix="siap-media-")
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://siap:siap@localhost:5432/siap_tanam_test")
os.environ["LOCAL_MEDIA_DIR"] = _tmp_media
os.environ["STORAGE_BACKEND"] = "local"
os.environ["SENSOR_SIMULATION"] = "off"  # tests post their own readings; simulator tests switch it on

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import text

from app.db import engine
from app.main import app


@pytest.fixture(scope="session", autouse=True)
def _schema():
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "migrations"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")  # also proves the migrations run from scratch
    from app.crop_seed import seed_crop_profiles
    from app.db import SessionLocal
    with SessionLocal() as db:
        seed_crop_profiles(db)
    yield


@pytest.fixture(autouse=True)
def _clean():
    with engine.begin() as c:
        c.execute(text("truncate recommendations, crop_suitability_items, crop_suitability_runs, soil_analyses, sensor_readings, plot_photos, plots restart identity cascade"))


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def make_image():
    def _make(fmt="JPEG", size=(32, 32)):
        buf = BytesIO()
        Image.new("RGB", size, (100, 70, 40)).save(buf, fmt)
        return buf.getvalue()
    return _make


@pytest.fixture
def plot(client):
    res = client.post("/api/plots", data={"name": "Kebun Uji"})
    assert res.status_code == 201
    return res.json()


@pytest.fixture
def reading(client):
    """Post a sensor reading for a plot: reading(plot, soil_ph=6.2, ...)."""
    def _post(plot, **values):
        body = {"plot_id": plot["id"], **values}
        res = client.post("/api/readings", json=body)
        assert res.status_code == 201, res.text
        return res.json()
    return _post


@pytest.fixture
def plot_with_photo(client, make_image):
    """A plot with one soil photo, area 1200 m² and elevation 1250 mdpl."""
    res = client.post(
        "/api/plots",
        data={"name": "Kebun Atas", "area_m2": "1200", "elevation_mdpl": "1250"},
        files={"photo": ("soil.jpg", make_image(), "image/jpeg")},
    )
    assert res.status_code == 201, res.text
    return res.json()
