def test_create_without_photo(client):
    res = client.post("/api/plots", data={"name": "  Kebun A  ", "area_m2": "1200", "water_source": "sumur"})
    assert res.status_code == 201
    body = res.json()
    assert body["name"] == "Kebun A"
    assert body["area_m2"] == 1200
    assert body["photo_url"] is None
    assert body["photo_count"] == 0
    assert body["external_ref"] is None  # hook for later increments


def test_create_with_photo_and_serve_it(client, make_image):
    res = client.post("/api/plots", data={"name": "Kebun B"}, files={"photo": ("s.jpg", make_image(), "image/jpeg")})
    assert res.status_code == 201
    url = res.json()["photo_url"]
    assert url.startswith("/media/plots/") and url.endswith(".jpg")
    assert res.json()["photo_count"] == 1
    served = client.get(url)
    assert served.status_code == 200 and served.headers["content-type"] == "image/jpeg"


def test_png_and_webp_accepted(client, make_image):
    for fmt, mime in (("PNG", "image/png"), ("WEBP", "image/webp")):
        res = client.post("/api/plots", data={"name": fmt}, files={"photo": ("p", make_image(fmt), mime)})
        assert res.status_code == 201, res.text


def test_rejects_wrong_declared_type(client):
    res = client.post("/api/plots", data={"name": "x"}, files={"photo": ("a.txt", b"hello", "text/plain")})
    assert res.status_code == 415
    assert res.json()["detail"]["errors"][0]["field"] == "photo"


def test_rejects_fake_image(client):
    res = client.post("/api/plots", data={"name": "x"}, files={"photo": ("a.jpg", b"not an image", "image/jpeg")})
    assert res.status_code == 422
    assert "not a valid image" in res.json()["detail"]["message"]


def test_rejects_declared_jpeg_that_is_really_gif(client, make_image):
    res = client.post("/api/plots", data={"name": "x"}, files={"photo": ("a.jpg", make_image("GIF"), "image/jpeg")})
    assert res.status_code == 415


def test_rejects_too_large(client):
    big = b"\xff\xd8\xff" + b"0" * (6 * 1024 * 1024)
    res = client.post("/api/plots", data={"name": "x"}, files={"photo": ("a.jpg", big, "image/jpeg")})
    assert res.status_code == 413
    assert "5 MB" in res.json()["detail"]["message"]


def test_failed_upload_creates_no_plot(client):
    client.post("/api/plots", data={"name": "x"}, files={"photo": ("a.txt", b"hi", "text/plain")})
    assert client.get("/api/plots").json() == []


def test_validation_errors(client):
    assert client.post("/api/plots", data={}).status_code == 422
    assert client.post("/api/plots", data={"name": "x", "area_m2": "-1"}).status_code == 422
    assert client.post("/api/plots", data={"name": "x", "latitude": "1"}).status_code == 422
    assert client.post("/api/plots", data={"name": "x", "water_source": "laut"}).status_code == 422
    assert client.post("/api/plots", data={"name": "x", "latitude": "99", "longitude": "1"}).status_code == 422


def test_list_and_get(client, plot):
    assert [p["id"] for p in client.get("/api/plots").json()] == [plot["id"]]
    assert client.get(f"/api/plots/{plot['id']}").json()["name"] == "Kebun Uji"
    assert client.get("/api/plots/00000000-0000-0000-0000-000000000000").status_code == 404
    assert client.get("/api/plots/not-a-uuid").status_code == 422


def test_village_and_landmark(client):
    res = client.post("/api/plots", data={"name": "K", "village": "RW 05", "landmark": "dekat mata air"})
    assert res.status_code == 201
    assert res.json()["village"] == "RW 05" and res.json()["landmark"] == "dekat mata air"


def test_add_and_list_photos(client, plot, make_image):
    pid = plot["id"]
    assert client.get(f"/api/plots/{pid}/photos").json() == []
    for _ in range(3):
        res = client.post(f"/api/plots/{pid}/photos", files={"photo": ("s.jpg", make_image(), "image/jpeg")})
        assert res.status_code == 201, res.text
        assert res.json()["url"].startswith(f"/media/plots/{pid}/")
    photos = client.get(f"/api/plots/{pid}/photos").json()
    assert len(photos) == 3
    assert photos[0]["created_at"] >= photos[-1]["created_at"]  # newest first
    detail = client.get(f"/api/plots/{pid}").json()
    assert detail["photo_count"] == 3 and detail["photo_url"] == photos[0]["url"]
    assert client.get(photos[0]["url"]).status_code == 200


def test_add_photo_errors_have_codes(client, plot, make_image):
    pid = plot["id"]
    res = client.post(f"/api/plots/{pid}/photos", files={"photo": ("a.txt", b"hi", "text/plain")})
    assert res.status_code == 415 and res.json()["detail"]["code"] == "photo_type"
    res = client.post(f"/api/plots/{pid}/photos", files={"photo": ("a.jpg", b"x" * (6 * 1024 * 1024), "image/jpeg")})
    assert res.status_code == 413 and res.json()["detail"]["code"] == "photo_too_large"
    res = client.post(f"/api/plots/{pid}/photos", files={"photo": ("a.jpg", b"fake", "image/jpeg")})
    assert res.status_code == 422 and res.json()["detail"]["errors"][0]["code"] == "photo_invalid"
    assert client.get(f"/api/plots/{pid}/photos").json() == []


def test_add_photo_unknown_plot(client, make_image):
    res = client.post("/api/plots/00000000-0000-0000-0000-000000000000/photos", files={"photo": ("s.jpg", make_image(), "image/jpeg")})
    assert res.status_code == 404 and res.json()["detail"]["code"] == "plot_not_found"


def test_list_summaries_are_null_without_data(client, plot):
    item = client.get("/api/plots").json()[0]
    assert item["latest_reading"] is None and item["latest_recommendation"] is None
    assert client.get(f"/api/plots/{plot['id']}").json()["latest_reading"] is None


def test_list_shows_newest_reading_summary(client, plot, reading):
    reading(plot, soil_moisture_pct=30, soil_ph=5.9, recorded_at="2026-01-01T00:00:00Z")
    reading(plot, device_id="sim-1", soil_moisture_pct=38, soil_temperature_c=19.4, soil_ph=6.2)
    summary = client.get("/api/plots").json()[0]["latest_reading"]
    assert summary["soil_moisture_pct"] == 38 and summary["soil_temperature_c"] == 19.4 and summary["soil_ph"] == 6.2
    assert summary["is_simulated"] is True
    assert client.get(f"/api/plots/{plot['id']}").json()["latest_moisture_pct"] == 38  # older field kept
