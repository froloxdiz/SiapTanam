"""Increment 4: recommendation, explanation templates, warnings."""
from datetime import date


def prepare(client, plot, reading, **values):
    """Reading + soil analysis + suitability for a plot; returns the suitability run."""
    reading(plot, **values)
    client.post(f"/api/plots/{plot['id']}/soil-analysis")
    return client.post(f"/api/plots/{plot['id']}/suitability").json()


def recommend(client, plot, **body):
    res = client.post(f"/api/plots/{plot['id']}/recommendations", json={"as_of": "2026-12-15", **body})
    assert res.status_code == 201, res.text
    return res.json()


def warning(rec, category):
    return next(w for w in rec["warnings"] if w["category"] == category)


def test_requires_suitability_run(client, plot):
    res = client.post(f"/api/plots/{plot['id']}/recommendations")
    assert res.status_code == 409 and res.json()["detail"]["code"] == "suitability_required"
    assert client.get(f"/api/plots/{plot['id']}/recommendations/latest").status_code == 404
    assert client.post("/api/plots/00000000-0000-0000-0000-000000000000/recommendations").status_code == 404


def test_recommendation_shape(client, plot_with_photo, reading):
    run = prepare(client, plot_with_photo, reading, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    rec = recommend(client, plot_with_photo)
    top = run["items"][0]
    assert rec["suitability_run_id"] == run["id"]
    assert rec["top_crop_key"] == top["crop_key"] and rec["top_score"] == top["score"]
    assert rec["is_sample_data"] is True
    assert rec["risk_level"] in {"rendah", "sedang", "tinggi"}
    assert rec["rainfall_flag"] == "cukup"                       # default flag
    # planting window: 2026-12-15 is a Tuesday, so the next Monday is 2026-12-21; window is 14 days
    assert (rec["planting_start"], rec["planting_end"]) == ("2026-12-21", "2027-01-03")
    assert date.fromisoformat(rec["planting_start"]).weekday() == 0
    assert [w["category"] for w in rec["warnings"]] == ["pupuk", "air", "lahan"]
    assert all(w["status"] in {"perhatian", "aman"} and set(w["text"]) == {"id", "en"} for w in rec["warnings"])
    assert all(set(r["text"]) == {"id", "en"} for r in rec["reasons"])
    assert client.get(f"/api/plots/{plot_with_photo['id']}/recommendations/latest").json()["id"] == rec["id"]


def test_reasons_use_real_values(client, plot_with_photo, reading):
    prepare(client, plot_with_photo, reading, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    rec = recommend(client, plot_with_photo)
    id_text = " ".join(r["text"]["id"] for r in rec["reasons"])
    en_text = " ".join(r["text"]["en"] for r in rec["reasons"])
    assert "pH 6,2" in id_text and "72%" in id_text and "19,4 °C" in id_text and "1.250 mdpl" in id_text
    assert "pH 6.2" in en_text and "1,250 masl" in en_text
    assert {r["code"] for r in rec["reasons"]} == {"soil", "ph", "moisture", "temperature", "elevation"}
    for r in rec["reasons"]:  # every sentence starts with a capital letter (or the word "pH")
        for lang in ("id", "en"):
            assert r["text"][lang][0].isupper() or r["text"][lang].startswith("pH"), r["text"][lang]


def test_estimates_scale_with_area(client, reading):
    def make(area):
        p = client.post("/api/plots", data={"name": f"A{area}", "area_m2": str(area), "elevation_mdpl": "1200"}).json()
        prepare(client, p, reading, soil_ph=6.0, soil_moisture_pct=40, soil_temperature_c=18)  # dry soil: water needed
        return recommend(client, p, rainfall="kering")
    small, big = make(500), make(1000)
    assert small["top_crop_key"] == big["top_crop_key"]
    se, be = small["estimates"], big["estimates"]
    assert be["water"]["liters_per_week"] == 2 * se["water"]["liters_per_week"] > 0
    assert be["fertilizer"]["kg_total"] == 2 * se["fertilizer"]["kg_total"]
    assert be["seed"]["quantity"] == 2 * se["seed"]["quantity"] and be["seed"]["area_m2"] == 1000
    assert be["water"]["tier"] in {"sedang", "banyak"}


def test_heavy_rain_delays_start_and_warns_about_fertilizer(client, plot_with_photo, reading):
    prepare(client, plot_with_photo, reading, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    normal = recommend(client, plot_with_photo)
    heavy = recommend(client, plot_with_photo, rainfall="lebat")
    assert heavy["rainfall_flag"] == "lebat" and heavy["planting_start"] == "2026-12-28"  # one week later
    assert warning(heavy, "pupuk")["status"] == "perhatian"
    assert "hujan lebat" in warning(heavy, "pupuk")["text"]["id"]
    assert warning(normal, "pupuk")["status"] == "aman"
    assert heavy["risk_level"] != "rendah"


def test_default_rainfall_setting(client, plot_with_photo, reading, monkeypatch):
    prepare(client, plot_with_photo, reading, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "default_rainfall", "kering")
    assert recommend(client, plot_with_photo)["rainfall_flag"] == "kering"
    assert recommend(client, plot_with_photo, rainfall="cukup")["rainfall_flag"] == "cukup"   # payload wins
    bad = client.post(f"/api/plots/{plot_with_photo['id']}/recommendations", json={"rainfall": "banjir"})
    assert bad.status_code == 422


def test_lahan_warning_for_elevation_outside_band(client, reading):
    # Cool, moist soil favours green beans (700-1500 mdpl), but this plot is at 300 mdpl.
    p = client.post("/api/plots", data={"name": "Dataran rendah", "elevation_mdpl": "300"}).json()
    prepare(client, p, reading, soil_ph=6.0, soil_moisture_pct=75, soil_temperature_c=20)
    rec = recommend(client, p)
    assert rec["top_crop_key"] == "buncis"
    lahan = warning(rec, "lahan")
    assert lahan["status"] == "perhatian"
    assert "300 mdpl" in lahan["text"]["id"] and "700–1.500 mdpl" in lahan["text"]["id"] and "Buncis" in lahan["text"]["id"]
    assert "300 masl" in lahan["text"]["en"]


def test_lahan_aman_hint_when_elevation_missing(client, reading):
    p = client.post("/api/plots", data={"name": "Tanpa mdpl", "area_m2": "500"}).json()
    prepare(client, p, reading, soil_ph=6.0, soil_moisture_pct=72, soil_temperature_c=19)
    rec = recommend(client, p)
    assert "elevation" not in {r["code"] for r in rec["reasons"]}
    lahan = warning(rec, "lahan")
    assert lahan["status"] == "aman"
    assert "Isi ketinggian lahan (mdpl)" in lahan["text"]["id"] and "Fill in the plot elevation" in lahan["text"]["en"]


def test_air_warning_for_dry_and_wet_soil(client, reading):
    p = client.post("/api/plots", data={"name": "Kering", "elevation_mdpl": "1200", "area_m2": "300"}).json()
    prepare(client, p, reading, soil_ph=6.0, soil_moisture_pct=20, soil_temperature_c=19)
    dry = warning(recommend(client, p), "air")
    assert dry["status"] == "perhatian" and "20%" in dry["text"]["id"] and "di bawah" in dry["text"]["id"]
    reading(p, soil_moisture_pct=97)
    client.post(f"/api/plots/{p['id']}/suitability")
    wet = warning(recommend(client, p), "air")
    assert wet["status"] == "perhatian" and "di atas" in wet["text"]["id"]


def test_recommendation_is_repeatable(client, plot_with_photo, reading):
    prepare(client, plot_with_photo, reading, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    a, b = recommend(client, plot_with_photo), recommend(client, plot_with_photo)
    strip = lambda r: {k: v for k, v in r.items() if k not in {"id", "created_at"}}
    assert strip(a) == strip(b) and a["id"] != b["id"]


def test_water_note_never_says_zero_liters(client, reading):
    # Rain (flag "cukup") covers the weekly need, but the soil is below the crop's moisture range.
    p = client.post("/api/plots", data={"name": "Tanah kering", "elevation_mdpl": "1200", "area_m2": "400"}).json()
    prepare(client, p, reading, soil_ph=6.0, soil_moisture_pct=25, soil_temperature_c=19)
    water = recommend(client, p, rainfall="cukup")["estimates"]["water"]
    assert water["tier"] != "secukupnya"
    assert water["liters_per_week"] == 0
    assert " 0 L" not in water["note"]["id"] and "Siram sedikit" in water["note"]["id"]
    assert "Water lightly" in water["note"]["en"]


def test_plot_list_shows_newest_recommendation(client, plot_with_photo, reading):
    prepare(client, plot_with_photo, reading, soil_ph=6.2, soil_moisture_pct=72, soil_temperature_c=19.4)
    rec = recommend(client, plot_with_photo, rainfall="lebat")
    summary = next(p for p in client.get("/api/plots").json() if p["id"] == plot_with_photo["id"])["latest_recommendation"]
    assert summary["top_crop_key"] == rec["top_crop_key"] and summary["top_score"] == rec["top_score"]
    assert summary["top_tier"] == rec["top_tier"]
    assert summary["planting_start"] == rec["planting_start"] and summary["risk_level"] == rec["risk_level"]
    assert summary["warning_count"] == sum(w["status"] == "perhatian" for w in rec["warnings"])
    assert summary["warning_count"] >= 1  # heavy rain always warns about fertilizer
