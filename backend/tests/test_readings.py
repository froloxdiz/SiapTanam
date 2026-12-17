from datetime import datetime, timedelta, timezone


def post(client, plot_id, **values):
    return client.post("/api/readings", json={"plot_id": plot_id, **values})


def test_ingest_and_latest(client, plot):
    res = post(client, plot["id"], device_id="d1", soil_moisture_pct=55.5, soil_ph=6.4)
    assert res.status_code == 201
    assert res.json()["recorded_at"]  # defaults to server time
    latest = client.get(f"/api/plots/{plot['id']}/readings/latest")
    assert latest.status_code == 200 and latest.json()["soil_ph"] == 6.4


def test_unknown_plot_is_404(client):
    res = post(client, "00000000-0000-0000-0000-000000000000", soil_ph=6)
    assert res.status_code == 404
    assert res.json()["detail"]["message"] == "Plot not found."


def test_validation(client, plot):
    assert post(client, plot["id"]).status_code == 422                               # no values
    assert post(client, plot["id"], soil_ph=20).status_code == 422                   # out of range
    assert post(client, plot["id"], soil_moisture_pct=-1).status_code == 422
    assert post(client, plot["id"], soil_ph="abc").status_code == 422
    future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    assert post(client, plot["id"], soil_ph=6, recorded_at=future).status_code == 422
    assert client.post("/api/readings", json={"soil_ph": 6}).status_code == 422      # plot_id missing


def test_latest_404_when_empty(client, plot):
    assert client.get(f"/api/plots/{plot['id']}/readings/latest").status_code == 404
    assert client.get(f"/api/plots/{plot['id']}/readings").json() == []
    assert client.get("/api/plots/00000000-0000-0000-0000-000000000000/readings").status_code == 404


def test_history_order_limit_and_range(client, plot):
    base = datetime.now(timezone.utc) - timedelta(hours=10)
    for i in range(5):
        at = (base + timedelta(hours=i)).isoformat()
        assert post(client, plot["id"], soil_moisture_pct=40 + i, recorded_at=at).status_code == 201
    rows = client.get(f"/api/plots/{plot['id']}/readings").json()
    assert [r["soil_moisture_pct"] for r in rows] == [44, 43, 42, 41, 40]  # newest first
    assert len(client.get(f"/api/plots/{plot['id']}/readings?limit=2").json()) == 2
    since = (base + timedelta(hours=3)).isoformat()
    assert len(client.get(f"/api/plots/{plot['id']}/readings", params={"since": since}).json()) == 2
    assert client.get(f"/api/plots/{plot['id']}/readings?limit=0").status_code == 422


def test_latest_uses_recorded_time_not_arrival_order(client, plot):
    now = datetime.now(timezone.utc)
    post(client, plot["id"], soil_ph=6.0, recorded_at=now.isoformat())
    post(client, plot["id"], soil_ph=5.0, recorded_at=(now - timedelta(hours=2)).isoformat())  # late arrival
    assert client.get(f"/api/plots/{plot['id']}/readings/latest").json()["soil_ph"] == 6.0


def test_readings_are_per_plot(client, plot):
    other = client.post("/api/plots", data={"name": "Lain"}).json()
    post(client, plot["id"], soil_ph=6)
    assert client.get(f"/api/plots/{other['id']}/readings").json() == []
