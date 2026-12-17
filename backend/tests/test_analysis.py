"""Increment 3: elevation, crop_profiles, soil analysis, crop suitability."""
from app.scoring import range_score, tier_for, total_score


# ---------------------------------------------------------------- elevation
def test_elevation_create_read_and_validation(client):
    res = client.post("/api/plots", data={"name": "A", "elevation_mdpl": "1250"})
    assert res.status_code == 201
    plot = res.json()
    assert plot["elevation_mdpl"] == 1250
    assert client.get(f"/api/plots/{plot['id']}").json()["elevation_mdpl"] == 1250
    assert client.get("/api/plots").json()[0]["elevation_mdpl"] == 1250

    assert client.post("/api/plots", data={"name": "B"}).json()["elevation_mdpl"] is None  # optional
    bad = client.post("/api/plots", data={"name": "C", "elevation_mdpl": "9000"})
    assert bad.status_code == 422 and bad.json()["detail"]["code"] == "invalid_request"
    assert client.post("/api/plots", data={"name": "D", "elevation_mdpl": "abc"}).status_code == 422


def test_patch_plot(client, plot):
    res = client.patch(f"/api/plots/{plot['id']}", json={"elevation_mdpl": 800, "village": "RW 02"})
    assert res.status_code == 200
    body = res.json()
    assert body["elevation_mdpl"] == 800 and body["village"] == "RW 02" and body["name"] == plot["name"]
    assert client.patch(f"/api/plots/{plot['id']}", json={"elevation_mdpl": None}).json()["elevation_mdpl"] is None
    assert client.patch(f"/api/plots/{plot['id']}", json={"elevation_mdpl": 6000}).status_code == 422
    assert client.patch(f"/api/plots/{plot['id']}", json={"name": ""}).status_code == 422
    assert client.patch(f"/api/plots/{plot['id']}", json={"latitude": 1.0}).status_code == 422  # needs longitude too
    assert client.patch("/api/plots/00000000-0000-0000-0000-000000000000", json={"name": "x"}).status_code == 404


# ---------------------------------------------------------------- crop_profiles seed
def test_seed_has_seven_crops_and_is_idempotent(client):
    from app.crop_seed import seed_crop_profiles
    from app.db import SessionLocal

    with SessionLocal() as db:
        assert seed_crop_profiles(db) == (0, 7)  # already seeded by the fixture: only updates
    crops = client.get("/api/crops").json()
    assert sorted(c["key"] for c in crops) == [
        "bawang_merah", "buncis", "cabai", "kentang", "kubis", "tomat", "wortel"
    ]
    kubis = next(c for c in crops if c["key"] == "kubis")
    assert (kubis["ph_min"], kubis["ph_max"], kubis["temp_tol_max"]) == (5.5, 6.5, 30)
    assert (kubis["elev_min"], kubis["elev_max"]) == (800, 2000)
    bawang = next(c for c in crops if c["key"] == "bawang_merah")
    assert bawang["ph_tol_max"] == 7.0
    assert all(c["is_reference_value"] and "id" in c["source_note"] for c in crops)


# ---------------------------------------------------------------- pure scoring rules
def test_tier_boundaries():
    assert [tier_for(s) for s in (100, 80, 79, 65, 64, 50, 49, 0)] == [
        "sangat_cocok", "sangat_cocok", "cocok", "cocok", "cukup", "cukup", "kurang_cocok", "kurang_cocok"
    ]


def test_range_score():
    assert range_score(6.0, 5.5, 6.5, 1.0) == 1.0
    assert range_score(28, 15, 24, 6.0, 30) == 0.7            # tolerated band
    assert range_score(33, 15, 24, 6.0, 30) == 0.5            # 3 beyond the tolerance limit
    assert range_score(7.5, 5.5, 6.5, 1.0) == 0.0


def test_total_score_renormalizes_missing_factors():
    full = {"ph": 1.0, "moisture": 1.0, "temperature": 1.0, "soil": 1.0, "elevation": 0.0}
    without = {k: v for k, v in full.items() if k != "elevation"}
    assert total_score(full) == 85          # elevation (weight 0.15) drags it down
    assert total_score(without) == 100      # weights re-normalized over the 4 present factors
    assert total_score({}) == 0


# ---------------------------------------------------------------- soil analysis
def test_soil_analysis_needs_a_photo(client, plot):
    res = client.post(f"/api/plots/{plot['id']}/soil-analysis")
    assert res.status_code == 409 and res.json()["detail"]["code"] == "photo_required"
    assert client.get(f"/api/plots/{plot['id']}/soil-analysis/latest").status_code == 404
    assert client.post("/api/plots/00000000-0000-0000-0000-000000000000/soil-analysis").status_code == 404


def test_soil_analysis_is_deterministic_and_sample(client, plot_with_photo, monkeypatch):
    """SOIL_ANALYSIS_MODE=sample keeps the old rule-based demo, always marked as sample data."""
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "soil_analysis_mode", "sample")
    pid = plot_with_photo["id"]
    a = client.post(f"/api/plots/{pid}/soil-analysis")
    assert a.status_code == 201
    a = a.json()
    assert a["is_sample_data"] is True
    assert a["soil_type"] in {"lempung", "lempung_berpasir", "liat", "pasir", "andosol"}
    assert a["confidence_label"] in {"tinggi", "sedang", "rendah"} and 0.6 <= a["confidence_score"] <= 0.9
    assert a["photo_url"].startswith("/media/plots/")
    b = client.post(f"/api/plots/{pid}/soil-analysis").json()
    assert (b["soil_type"], b["confidence_score"], b["warna_tanah"], b["tekstur"]) == (
        a["soil_type"], a["confidence_score"], a["warna_tanah"], a["tekstur"]
    )
    assert b["id"] != a["id"]
    assert client.get(f"/api/plots/{pid}/soil-analysis/latest").json()["id"] == b["id"]


def test_soil_analysis_moisture_trait_follows_latest_reading(client, plot_with_photo, reading):
    pid = plot_with_photo["id"]
    reading(plot_with_photo, soil_moisture_pct=75)
    assert client.post(f"/api/plots/{pid}/soil-analysis").json()["tampak_lembap"] == "lembap"
    reading(plot_with_photo, soil_moisture_pct=20)
    assert client.post(f"/api/plots/{pid}/soil-analysis").json()["tampak_lembap"] == "kering"


# ---------------------------------------------------------------- suitability
def test_suitability_needs_inputs(client, plot):
    res = client.post(f"/api/plots/{plot['id']}/suitability")
    assert res.status_code == 409 and res.json()["detail"]["code"] == "no_inputs"
    assert client.get(f"/api/plots/{plot['id']}/suitability/latest").status_code == 404


def test_suitability_ranks_all_seven_crops(client, plot_with_photo, reading):
    pid = plot_with_photo["id"]
    reading(plot_with_photo, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    client.post(f"/api/plots/{pid}/soil-analysis")
    res = client.post(f"/api/plots/{pid}/suitability")
    assert res.status_code == 201
    run = res.json()
    assert run["is_sample_data"] is True
    assert run["factors_used"] == ["ph", "temperature", "moisture", "soil", "elevation"]
    assert run["inputs"]["elevation_mdpl"] == 1250 and run["inputs"]["ph"] == 6.2
    items = run["items"]
    assert [i["rank"] for i in items] == list(range(1, 8))
    scores = [i["score"] for i in items]
    assert scores == sorted(scores, reverse=True) and all(0 <= s <= 100 for s in scores)
    assert {i["crop_key"] for i in items} == {"kubis", "wortel", "tomat", "cabai", "kentang", "bawang_merah", "buncis"}
    tiers = {"sangat_cocok", "cocok", "cukup", "kurang_cocok"}
    assert all(i["tier"] in tiers and "elevation" in i["factor_scores"] for i in items)
    # Highland plot at 1250 mdpl: shallot (0-450 mdpl) must rank below cabbage (800-2000 mdpl).
    rank = {i["crop_key"]: i["rank"] for i in items}
    assert rank["kubis"] < rank["bawang_merah"]
    assert client.get(f"/api/plots/{pid}/suitability/latest").json()["id"] == run["id"]


def test_suitability_skips_elevation_when_null(client, reading):
    plot = client.post("/api/plots", data={"name": "Tanpa mdpl"}).json()
    reading(plot, soil_ph=6.0, soil_moisture_pct=70, air_temperature_c=20)
    run = client.post(f"/api/plots/{plot['id']}/suitability").json()
    assert run["factors_used"] == ["ph", "temperature", "moisture"]       # no soil photo, no elevation
    assert run["inputs"]["temperature_source"] == "air"                    # falls back to air temperature
    assert all("elevation" not in i["factor_scores"] for i in run["items"])
    # Cabbage fits all three given values perfectly, so the re-normalized score is 100, not diluted.
    assert next(i for i in run["items"] if i["crop_key"] == "kubis")["score"] == 100


def test_suitability_with_only_elevation(client):
    plot = client.post("/api/plots", data={"name": "Hanya mdpl", "elevation_mdpl": "300"}).json()
    run = client.post(f"/api/plots/{plot['id']}/suitability").json()
    assert run["factors_used"] == ["elevation"]
    assert run["items"][0]["crop_key"] in {"cabai", "bawang_merah", "tomat"}   # lowland crops win at 300 mdpl


# ---------------------------------------------------------------- trained photo model
LABELS = ["Alluvial soil", "Black Soil", "Clay soil", "Red soil"]


class FakeModel:
    """Stands in for the real model so a test can choose the class."""
    name = "fake:model"

    def __init__(self, index: int, score: float = 0.9):
        rest = (1 - score) / 3
        self.probs = {l: (score if i == index else rest) for i, l in enumerate(LABELS)}
        self.label = LABELS[index]
        self.score = score

    def predict(self, data):
        from app.soil_model import Prediction
        return Prediction(self.label, self.score, self.probs, self.name)


def test_real_model_analysis(client, plot_with_photo):
    """Runs the real model file in models/ (ONNX) on the stored photo."""
    pid = plot_with_photo["id"]
    res = client.post(f"/api/plots/{pid}/soil-analysis")
    assert res.status_code == 201, res.text
    a = res.json()
    assert a["is_sample_data"] is False
    assert a["model_name"] in {"onnx:soil_model.onnx", "keras:soil_model.keras"}
    assert a["soil_type"] in {"aluvial", "tanah_hitam", "liat", "tanah_merah"}
    assert set(a["probabilities"]) == set(LABELS) and abs(sum(a["probabilities"].values()) - 1) < 0.01
    assert a["confidence_score"] == max(a["probabilities"].values())
    assert a["confidence_label"] in {"tinggi", "sedang", "rendah"}
    assert a["tampak_lembap"] == "tidak_diketahui"          # no sensor reading yet
    again = client.post(f"/api/plots/{pid}/soil-analysis").json()
    assert again["soil_type"] == a["soil_type"] and again["probabilities"] == a["probabilities"]  # deterministic
    assert client.get("/api/health").json()["soil_model"] in {"onnx:soil_model.onnx", "keras:soil_model.keras"}


def test_model_classes_map_to_soil_keys(client, plot_with_photo, monkeypatch):
    pid = plot_with_photo["id"]
    expected = {0: "aluvial", 1: "tanah_hitam", 2: "liat", 3: "tanah_merah"}
    for i, soil in expected.items():
        monkeypatch.setattr("app.routers.analysis.get_soil_model", lambda i=i: FakeModel(i))
        a = client.post(f"/api/plots/{pid}/soil-analysis").json()
        assert a["soil_type"] == soil and a["confidence_label"] == "tinggi" and a["model_name"] == "fake:model"


def test_low_confidence_label(client, plot_with_photo, monkeypatch):
    monkeypatch.setattr("app.routers.analysis.get_soil_model", lambda: FakeModel(2, score=0.4))
    a = client.post(f"/api/plots/{plot_with_photo['id']}/soil-analysis").json()
    assert a["confidence_label"] == "rendah" and a["confidence_score"] == 0.4


def test_model_missing_gives_clear_error(client, plot_with_photo, monkeypatch):
    from app.soil_model import ModelUnavailable

    def boom():
        raise ModelUnavailable("no files")
    monkeypatch.setattr("app.routers.analysis.get_soil_model", boom)
    res = client.post(f"/api/plots/{plot_with_photo['id']}/soil-analysis")
    assert res.status_code == 503 and res.json()["detail"]["code"] == "model_unavailable"


def test_suitability_uses_each_model_soil_class(client, plot_with_photo, reading, monkeypatch):
    """The soil factor must work for all four classes, and clay must score lower than alluvial for cabbage."""
    pid = plot_with_photo["id"]
    reading(plot_with_photo, soil_ph=6.0, soil_moisture_pct=72, soil_temperature_c=19)
    soil_factor = {}
    for i, soil in enumerate(["aluvial", "tanah_hitam", "liat", "tanah_merah"]):
        monkeypatch.setattr("app.routers.analysis.get_soil_model", lambda i=i: FakeModel(i))
        client.post(f"/api/plots/{pid}/soil-analysis")
        run = client.post(f"/api/plots/{pid}/suitability")
        assert run.status_code == 201, run.text
        run = run.json()
        assert "soil" in run["factors_used"] and run["inputs"]["soil_type"] == soil
        assert len(run["items"]) == 7 and all(0 <= it["factor_scores"]["soil"] <= 1 for it in run["items"])
        soil_factor[soil] = next(it for it in run["items"] if it["crop_key"] == "kubis")["factor_scores"]["soil"]
    assert soil_factor["aluvial"] > soil_factor["tanah_merah"] > soil_factor["liat"]
    assert 0 < min(soil_factor.values())


def test_recommendation_works_with_model_soil(client, plot_with_photo, reading, monkeypatch):
    pid = plot_with_photo["id"]
    reading(plot_with_photo, soil_ph=6.0, soil_moisture_pct=72, soil_temperature_c=19)
    monkeypatch.setattr("app.routers.analysis.get_soil_model", lambda: FakeModel(3))
    client.post(f"/api/plots/{pid}/soil-analysis")
    assert client.post(f"/api/plots/{pid}/suitability").status_code == 201
    res = client.post(f"/api/plots/{pid}/recommendations", json={})
    assert res.status_code == 201, res.text
    assert "tanah merah" in str(res.json()).lower() or "red soil" in str(res.json()).lower()


def test_keras_and_onnx_agree(make_image):
    """The ONNX file must give the same answer as the .keras file it was exported from (skipped without TensorFlow)."""
    import pytest
    pytest.importorskip("keras")
    pytest.importorskip("tensorflow")
    from pathlib import Path
    from app.soil_model import SoilModel
    d = Path(__file__).resolve().parents[2] / "models"
    a, b = SoilModel(d, "onnx"), SoilModel(d, "keras")
    img = make_image("JPEG", (300, 200))
    pa, pb = a.predict(img), b.predict(img)
    assert pa.label == pb.label
    assert all(abs(pa.probabilities[k] - pb.probabilities[k]) < 0.01 for k in pa.probabilities)


# ---------------------------------------------------------------- delete photo
def _photo_files(client, plot_id):
    return [p["url"] for p in client.get(f"/api/plots/{plot_id}/photos").json()]


def test_delete_photo(client, plot_with_photo, make_image):
    import os
    from app.storage import get_storage
    pid = plot_with_photo["id"]
    photos = client.get(f"/api/plots/{pid}/photos").json()
    assert len(photos) == 1
    path = get_storage().root / photos[0]["url"].removeprefix("/media/")
    assert path.exists()

    res = client.delete(f"/api/plots/{pid}/photos/{photos[0]['id']}")
    assert res.status_code == 204 and res.content == b""
    assert client.get(f"/api/plots/{pid}/photos").json() == []
    assert not path.exists()                                           # file removed from storage
    assert client.get(f"/api/plots/{pid}").json()["photo_count"] == 0
    assert client.get(f"/api/plots/{pid}").json()["photo_url"] is None
    again = client.delete(f"/api/plots/{pid}/photos/{photos[0]['id']}")
    assert again.status_code == 404 and again.json()["detail"]["code"] == "photo_not_found"


def test_delete_photo_wrong_plot_or_unknown(client, plot_with_photo, plot):
    photo = client.get(f"/api/plots/{plot_with_photo['id']}/photos").json()[0]
    assert client.delete(f"/api/plots/{plot['id']}/photos/{photo['id']}").status_code == 404   # belongs to another plot
    assert client.delete(f"/api/plots/{plot_with_photo['id']}/photos/00000000-0000-0000-0000-000000000000").status_code == 404
    assert client.delete(f"/api/plots/00000000-0000-0000-0000-000000000000/photos/{photo['id']}").status_code == 404
    assert len(client.get(f"/api/plots/{plot_with_photo['id']}/photos").json()) == 1            # still there


def test_delete_photo_removes_derived_results_but_keeps_other_photos(client, plot_with_photo, reading, make_image):
    pid = plot_with_photo["id"]
    reading(plot_with_photo, soil_ph=6.0, soil_moisture_pct=70, soil_temperature_c=19)
    old = client.get(f"/api/plots/{pid}/photos").json()[0]
    new = client.post(f"/api/plots/{pid}/photos", files={"photo": ("b.jpg", make_image(), "image/jpeg")}).json()
    analysis = client.post(f"/api/plots/{pid}/soil-analysis").json()
    assert analysis["photo_id"] == new["id"]
    assert client.post(f"/api/plots/{pid}/suitability").status_code == 201
    assert client.post(f"/api/plots/{pid}/recommendations", json={}).status_code == 201

    # Deleting the OLD photo changes nothing about the results built on the new one.
    assert client.delete(f"/api/plots/{pid}/photos/{old['id']}").status_code == 204
    assert client.get(f"/api/plots/{pid}/soil-analysis/latest").status_code == 200
    assert client.get(f"/api/plots/{pid}/suitability/latest").status_code == 200

    # Deleting the analysed photo removes the analysis, the suitability result and the recommendation.
    assert client.delete(f"/api/plots/{pid}/photos/{new['id']}").status_code == 204
    assert client.get(f"/api/plots/{pid}/soil-analysis/latest").status_code == 404
    assert client.get(f"/api/plots/{pid}/suitability/latest").status_code == 404
    assert client.get(f"/api/plots/{pid}/recommendations/latest").status_code == 404
    assert client.get(f"/api/plots/{pid}").status_code == 200           # the plot and its readings stay
    assert client.get(f"/api/plots/{pid}/readings").json()


def test_delete_plot_removes_everything_of_that_plot_only(client, plot_with_photo, plot, reading, make_image):
    from app.storage import get_storage
    pid = plot_with_photo["id"]
    reading(plot_with_photo, soil_ph=6.0, soil_moisture_pct=70, soil_temperature_c=19)
    reading(plot, soil_ph=6.5)
    client.post(f"/api/plots/{pid}/photos", files={"photo": ("b.jpg", make_image(), "image/jpeg")})
    assert client.post(f"/api/plots/{pid}/soil-analysis").status_code == 201
    assert client.post(f"/api/plots/{pid}/suitability").status_code == 201
    assert client.post(f"/api/plots/{pid}/recommendations", json={}).status_code == 201
    paths = [get_storage().root / p["url"].removeprefix("/media/") for p in client.get(f"/api/plots/{pid}/photos").json()]
    assert len(paths) == 2 and all(p.exists() for p in paths)

    res = client.delete(f"/api/plots/{pid}")
    assert res.status_code == 204 and res.content == b""
    assert client.get(f"/api/plots/{pid}").status_code == 404
    assert client.get(f"/api/plots/{pid}/photos").status_code == 404
    assert not any(p.exists() for p in paths)                          # files removed from storage
    assert [p["id"] for p in client.get("/api/plots").json()] == [plot["id"]]
    assert client.get(f"/api/plots/{plot['id']}/readings").json()      # the other plot keeps its data

    again = client.delete(f"/api/plots/{pid}")
    assert again.status_code == 404 and again.json()["detail"]["code"] == "plot_not_found"
