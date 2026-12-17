"""Simulated sensors (no IoT yet) and the crop-model blend in the suitability score."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app import simulator
from app.config import get_settings


@pytest.fixture
def sim_on(monkeypatch):
    monkeypatch.setenv("SENSOR_SIMULATION", "on")
    get_settings.cache_clear()
    yield
    monkeypatch.setenv("SENSOR_SIMULATION", "off")
    get_settings.cache_clear()


# ------------------------------------------------------------------ simulator
def test_values_are_repeatable_and_in_valid_ranges():
    pid = uuid.uuid4()
    t = datetime(2026, 12, 17, 3, 10, tzinfo=timezone.utc)
    assert simulator.reading_values(pid, 1250, t) == simulator.reading_values(pid, 1250, t)
    for k in range(0, 96 * 10):
        v = simulator.reading_values(pid, 1250, t - timedelta(minutes=30 * k))
        assert 0 <= v["soil_moisture_pct"] <= 100 and 4 <= v["soil_ph"] <= 9 and 0 <= v["air_humidity_pct"] <= 100
        assert v["light_lux"] >= 0 and v["rainfall_mm"] >= 0


def test_values_vary_between_plots_and_through_time():
    t = datetime(2026, 12, 17, 3, 10, tzinfo=timezone.utc)
    plots = [uuid.UUID(int=i * 7919 + 13) for i in range(8)]
    ph = {simulator.reading_values(p, 1250, t)["soil_ph"] for p in plots}
    moisture = {round(simulator.reading_values(p, 1250, t)["soil_moisture_pct"]) for p in plots}
    assert len(ph) >= 6 and len(moisture) >= 5            # each plot has its own character
    day = [simulator.reading_values(plots[0], 1250, t + timedelta(minutes=30 * k)) for k in range(48)]
    air = [d["air_temperature_c"] for d in day]
    assert max(air) - min(air) > 4                         # day/night swing
    assert min(d["light_lux"] for d in day) == 0 and max(d["light_lux"] for d in day) > 20000
    month = [simulator.reading_values(plots[0], 1250, t + timedelta(minutes=30 * k)) for k in range(48 * 30)]
    assert any(d["rainfall_mm"] > 0 for d in month) and any(d["rainfall_mm"] == 0 for d in month)


def test_higher_plots_are_cooler():
    t = datetime(2026, 12, 17, 6, 0, tzinfo=timezone.utc)
    pid = uuid.uuid4()
    low = simulator.reading_values(pid, 300, t)["air_temperature_c"]
    high = simulator.reading_values(pid, 1800, t)["air_temperature_c"]
    assert low - high > 7


def test_new_plot_gets_48_hours_straight_away(client, sim_on):
    plot = client.post("/api/plots", data={"name": "Baru", "elevation_mdpl": "1250"}).json()
    assert plot["latest_moisture_pct"] is not None
    rows = client.get(f"/api/plots/{plot['id']}/readings", params={"limit": 500}).json()
    assert len(rows) == simulator.MAX_BACKFILL_SLOTS
    assert all(r["device_id"].startswith("sim-") for r in rows)
    latest = client.get(f"/api/plots/{plot['id']}/readings/latest").json()
    assert all(latest[k] is not None for k in (
        "soil_moisture_pct", "soil_temperature_c", "soil_ph", "soil_ec_ms_cm",
        "air_temperature_c", "air_humidity_pct", "rainfall_mm", "light_lux"))


def test_simulate_endpoint_only_adds_missing_slots(client, sim_on):
    plot = client.post("/api/plots", data={"name": "Baru"}).json()
    res = client.post(f"/api/plots/{plot['id']}/readings/simulate")
    assert res.status_code == 200 and res.json()["simulation"] == "on"
    assert res.json()["added"] <= 1                        # already filled when the plot was created
    assert res.json()["latest"]["plot_id"] == plot["id"]
    assert client.post("/api/plots/00000000-0000-0000-0000-000000000000/readings/simulate").status_code == 404


def test_catch_up_after_a_gap(client, sim_on):
    from app.db import SessionLocal
    from app.models import Plot
    plot = client.post("/api/plots", data={"name": "Lama"}).json()
    with SessionLocal() as db:
        p = db.get(Plot, uuid.UUID(plot["id"]))
        later = datetime.now(timezone.utc) + timedelta(hours=3)
        assert simulator.ensure_readings(db, p, later) == 6      # 3 hours = 6 half-hour slots
        assert simulator.ensure_readings(db, p, later) == 0      # nothing twice


def test_simulation_off_adds_nothing_and_real_readings_are_untouched(client, reading):
    plot = client.post("/api/plots", data={"name": "Nyata"}).json()
    assert plot["latest_moisture_pct"] is None
    res = client.post(f"/api/plots/{plot['id']}/readings/simulate")
    assert res.json() == {"simulation": "off", "added": 0, "latest": None}
    reading(plot, soil_ph=6.1, soil_moisture_pct=55)
    assert client.post(f"/api/plots/{plot['id']}/readings/simulate").json()["latest"]["soil_ph"] == 6.1


def test_real_readings_are_kept_when_simulation_is_on(client, reading, sim_on):
    plot = client.post("/api/plots", data={"name": "Campur"}).json()
    r = reading(plot, soil_ph=6.1, device_id="esp32-01")
    got = client.get(f"/api/plots/{plot['id']}/readings", params={"limit": 500}).json()
    assert any(x["id"] == r["id"] for x in got)
    assert len([x for x in got if x["device_id"].startswith("sim-")]) == simulator.MAX_BACKFILL_SLOTS


# ------------------------------------------------------------------ crop model blend
def _suit(client, plot, reading, **values):
    base = dict(soil_ph=6.2, soil_moisture_pct=60, soil_temperature_c=19, air_temperature_c=19, air_humidity_pct=80)
    base.update(values)
    reading(plot, **base)
    client.post(f"/api/plots/{plot['id']}/soil-analysis")
    res = client.post(f"/api/plots/{plot['id']}/suitability")
    assert res.status_code == 201, res.text
    return res.json()


def test_blend_uses_the_model_and_records_it(client, plot_with_photo, reading):
    run = _suit(client, plot_with_photo, reading)
    m = run["inputs"]["model"]
    assert m["used"] is True and "model" in run["factors_used"]
    assert m["weight"] == 0.3 and m["rainfall_assumed_mm"] == 2000.0
    assert m["inputs"]["humidity"] == 80 and m["inputs"]["ph"] == 6.2 and m["inputs"]["rainfall"] == 2000.0
    assert len(m["top"]) == 5 and m["top"][0]["probability"] >= m["top"][-1]["probability"]
    assert set(m["per_crop"]) == {i["crop_key"] for i in run["items"]}
    for i in run["items"]:
        pc = m["per_crop"][i["crop_key"]]
        assert 0 <= pc["probability"] <= 1 and 0 <= pc["model_score"] <= 100
        assert abs(i["score"] - (0.7 * pc["rule_score"] + 0.3 * pc["model_score"])) < 0.6   # rounding only


def test_blend_never_lets_the_model_decide_alone(client, plot_with_photo, reading):
    """The model is band-sharp, so it may only move the rule score by its weight (30 points at most)."""
    run = _suit(client, plot_with_photo, reading)
    for i in run["items"]:
        pc = run["inputs"]["model"]["per_crop"][i["crop_key"]]
        assert abs(i["score"] - pc["rule_score"]) <= 30.5


def test_without_humidity_it_falls_back_to_rules(client, plot_with_photo, reading):
    run = _suit(client, plot_with_photo, reading, air_humidity_pct=None)
    m = run["inputs"]["model"]
    assert m["used"] is False and m["reason"] == "missing_inputs" and "model" not in run["factors_used"]


def test_out_of_range_inputs_fall_back(client, plot_with_photo, reading):
    run = _suit(client, plot_with_photo, reading, air_temperature_c=44.9, soil_temperature_c=None)
    assert run["inputs"]["model"]["used"] is True          # still inside the limits
    plot2 = client.post("/api/plots", data={"name": "Panas", "elevation_mdpl": "100"}).json()
    run2 = _suit(client, plot2, reading, air_temperature_c=47, soil_temperature_c=None)
    assert run2["inputs"]["model"]["used"] is False and run2["inputs"]["model"]["reason"] == "out_of_range"


def test_model_can_be_switched_off(client, plot_with_photo, reading, monkeypatch):
    monkeypatch.setenv("CROP_MODEL_MODE", "off")
    get_settings.cache_clear()
    try:
        run = _suit(client, plot_with_photo, reading)
    finally:
        monkeypatch.delenv("CROP_MODEL_MODE")
        get_settings.cache_clear()
    assert run["inputs"]["model"]["used"] is False and run["inputs"]["model"]["reason"] == "off"


def test_model_is_band_sharp_not_agronomic():
    """Documents the limit the report must state: the same weather flips the answer at a band edge."""
    from app.crop_model import get_crop_model
    m = get_crop_model()
    wet = m.predict(19, 80, 6.2, 1800).probabilities
    dry = m.predict(19, 80, 6.2, 600).probabilities
    assert max(wet, key=wet.get) != max(dry, key=dry.get)
    assert max(dry.values()) > 0.8                         # confident, but only inside the dataset's bands


def test_simulated_plots_get_different_results(client, make_image, sim_on):
    """Varied simulated sensors must give varied results, otherwise the demo looks fake.

    The model's rainfall input is a fixed assumption (2,000 mm/year), which favours tomato everywhere, so the
    variety to check is in the scores and in the runners-up, not only in the winner.
    """
    runs = []
    for n in range(6):
        p = client.post("/api/plots", data={"name": f"P{n}", "elevation_mdpl": str(900 + 150 * n)},
                        files={"photo": ("s.jpg", make_image(), "image/jpeg")}).json()
        client.post(f"/api/plots/{p['id']}/soil-analysis")
        res = client.post(f"/api/plots/{p['id']}/suitability")
        assert res.status_code == 201 and res.json()["inputs"]["model"]["used"] is True
        runs.append(res.json())
    assert len({tuple(i["score"] for i in r["items"]) for r in runs}) == 6        # every plot scores differently
    assert len({tuple(i["crop_key"] for i in r["items"][:3]) for r in runs}) >= 3   # and the top three differ
