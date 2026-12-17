#!/usr/bin/env python3
"""Sensor simulator: posts realistic JSON readings to the Siap Tanam API.

Uses only the Python standard library, so it runs without installing anything.

Examples:
  python scripts/simulate_sensors.py                          # every plot, one reading per 10 s, forever
  python scripts/simulate_sensors.py --plot-id <uuid> --interval 5 --count 20
  python scripts/simulate_sensors.py --backfill-hours 48      # first fill 48 h of history, then go live
"""
import argparse
import json
import math
import os
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

LOCAL_UTC_OFFSET_H = 7  # Indonesia (WIB), used for the day and night cycle


def http(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.status, json.loads(res.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read())
        except Exception:
            return e.code, None


class PlotSim:
    """Keeps a slowly changing state per plot, so consecutive readings look believable."""

    def __init__(self, plot_id, rng):
        self.plot_id = plot_id
        self.rng = rng
        self.moisture = rng.uniform(40, 65)
        self.ph = rng.uniform(5.6, 6.8)
        self.ec = rng.uniform(0.6, 1.6)
        self.raining_until = None
        self.device_id = f"sim-{str(plot_id)[:8]}"

    def reading(self, at):
        r = self.rng
        local_hour = (at.hour + at.minute / 60 + LOCAL_UTC_OFFSET_H) % 24
        day = math.sin(math.pi * (local_hour - 6) / 12) if 6 <= local_hour <= 18 else 0.0  # 0 at night, 1 at noon
        temp_wave = math.sin(2 * math.pi * (local_hour - 9) / 24)  # coolest near 03:00, warmest near 15:00

        # Rain: rare, lasts a short while, mostly in the afternoon in the highlands.
        if self.raining_until and at < self.raining_until:
            rain = max(0.0, r.gauss(2.5, 1.2))
        else:
            self.raining_until = None
            if r.random() < (0.02 if 13 <= local_hour <= 18 else 0.004):
                self.raining_until = at + timedelta(minutes=r.randint(20, 90))
            rain = 0.0

        # Moisture: slow drying, jumps up when it rains.
        self.moisture += rain * 1.2 - (0.08 + 0.12 * day) + r.gauss(0, 0.15)
        self.moisture = min(92.0, max(18.0, self.moisture))
        self.ph = min(7.4, max(5.0, self.ph + r.gauss(0, 0.01)))
        self.ec = min(3.0, max(0.2, self.ec + r.gauss(0, 0.01) - rain * 0.01))

        air_t = 22.5 + 4.5 * temp_wave + r.gauss(0, 0.3) - (1.5 if rain else 0)
        humidity = min(100.0, max(35.0, 78 - 14 * temp_wave + (12 if rain else 0) + r.gauss(0, 1.5)))
        light = 0.0 if day == 0 else max(0.0, 62000 * day * (0.25 if rain else r.uniform(0.7, 1.0)))

        return {
            "plot_id": str(self.plot_id),
            "device_id": self.device_id,
            "recorded_at": at.isoformat(),
            "soil_moisture_pct": round(self.moisture, 1),
            "soil_temperature_c": round(air_t - 2.0 + r.gauss(0, 0.2), 1),
            "soil_ph": round(self.ph, 2),
            "soil_ec_ms_cm": round(self.ec, 2),
            "air_temperature_c": round(air_t, 1),
            "air_humidity_pct": round(humidity, 1),
            "rainfall_mm": round(rain, 1),
            "light_lux": round(light),
        }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default=os.environ.get("API_BASE_URL", "http://localhost:8000"), help="API base URL")
    ap.add_argument("--plot-id", action="append", help="plot UUID, repeatable. Default: every existing plot")
    ap.add_argument("--interval", type=float, default=10.0, help="seconds between readings (default 10)")
    ap.add_argument("--count", type=int, default=0, help="readings per plot, then stop (default 0 = run forever)")
    ap.add_argument("--backfill-hours", type=float, default=0, help="first post this many hours of history")
    ap.add_argument("--backfill-step-min", type=float, default=15, help="minutes between backfilled readings")
    ap.add_argument("--seed", type=int, help="random seed for repeatable data")
    args = ap.parse_args()

    api = args.api.rstrip("/")
    rng = random.Random(args.seed)

    plot_ids = args.plot_id
    if not plot_ids:
        status, plots = http("GET", f"{api}/api/plots")
        if status != 200:
            sys.exit(f"Could not list plots from {api} (HTTP {status}). Is the API running?")
        plot_ids = [p["id"] for p in plots]
        if not plot_ids:
            sys.exit("There are no plots yet. Create one in the app first, or pass --plot-id.")

    sims = [PlotSim(pid, rng) for pid in plot_ids]
    sent = failed = 0

    def post(sim, at):
        nonlocal sent, failed
        status, body = http("POST", f"{api}/api/readings", sim.reading(at))
        if status == 201:
            sent += 1
            return body
        failed += 1
        msg = (body or {}).get("detail", {}).get("message", "") if isinstance(body, dict) else ""
        print(f"  ! plot {sim.plot_id}: HTTP {status} {msg}", file=sys.stderr)
        return None

    if args.backfill_hours > 0:
        step = timedelta(minutes=args.backfill_step_min)
        start = datetime.now(timezone.utc) - timedelta(hours=args.backfill_hours)
        n = int(args.backfill_hours * 60 / args.backfill_step_min)
        print(f"Backfilling {n} readings for {len(sims)} plot(s)...")
        for i in range(n):
            for sim in sims:
                post(sim, start + step * i)
        print(f"Backfill done: {sent} sent, {failed} failed.")

    print(f"Live mode: {len(sims)} plot(s), one reading every {args.interval:g} s. Press Ctrl+C to stop.")
    tick = 0
    try:
        while args.count == 0 or tick < args.count:
            now = datetime.now(timezone.utc)
            for sim in sims:
                body = post(sim, now)
                if body:
                    print(f"{now:%H:%M:%S} {sim.plot_id} moisture={body['soil_moisture_pct']}% "
                          f"pH={body['soil_ph']} air={body['air_temperature_c']}C rain={body['rainfall_mm']}mm")
            tick += 1
            if args.count == 0 or tick < args.count:
                time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nStopped.")
    print(f"Total: {sent} sent, {failed} failed.")
    sys.exit(1 if failed and not sent else 0)


if __name__ == "__main__":
    main()
