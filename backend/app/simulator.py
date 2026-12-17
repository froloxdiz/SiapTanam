"""Simulated field sensors, used while there is no real IoT hardware (SENSOR_SIMULATION=on).

The values are a pure function of the plot and the clock, so history can be filled in after the fact and the same
time always gives the same value. They vary in three ways:
  * between plots: every plot gets its own soil pH, wetness, soil conditions and temperature offset (from its id),
    and air temperature falls with elevation (about 6.5 deg C per 1,000 m);
  * through the day: air temperature, humidity and light follow the sun, with a cloudy or clear day on top;
  * through the weather: some days are dry, others have afternoon showers. Rain wets the soil, lowers light and soil
    pH slightly, and dries out over the next hours.
One reading is made per 30-minute slot, like a real device that reports every 30 minutes. Readings are saved with
device_id "sim-<plot id>", so the app can tell them from real readings.
"""
import hashlib
import math
import random
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Plot, SensorReading

SLOT = timedelta(minutes=30)
WIB = timezone(timedelta(hours=7))  # Indonesia (west), the day and night cycle follows local time
MAX_BACKFILL_SLOTS = 96             # 48 hours
DEFAULT_ELEVATION_M = 1250          # Desa Cibodas, Lembang, when the plot has no elevation


def _unit(*parts) -> float:
    """A repeatable pseudo-random number in [0, 1) from any values."""
    h = hashlib.sha256("|".join(str(p) for p in parts).encode()).digest()
    return int.from_bytes(h[:8], "big") / 2**64


def _slot_index(at: datetime) -> int:
    return int(at.timestamp() // SLOT.total_seconds())


def slot_time(index: int) -> datetime:
    return datetime.fromtimestamp(index * SLOT.total_seconds(), tz=timezone.utc)


def profile(plot_id: uuid.UUID, elevation_m: int | None) -> dict:
    """The fixed character of one plot."""
    u = lambda name: _unit("plot", plot_id, name)  # noqa: E731
    return {
        "elevation": elevation_m if elevation_m is not None else DEFAULT_ELEVATION_M,
        "moisture_base": 28 + 32 * u("moisture"),     # 28..60 % : sandy and free-draining to heavy and wet
        "ph": 5.5 + 1.6 * u("ph"),                    # 5.5..7.1
        "ec": 0.5 + 1.3 * u("ec"),                    # 0.5..1.8 mS/cm
        "temp_offset": -0.8 + 1.6 * u("temp"),        # shade, slope, wind
        "drain": 0.7 + 0.6 * u("drain"),              # how fast rain water leaves the soil
    }


def _day_weather(day: str) -> dict:
    """Weather shared by every plot in the village on one local day."""
    w = _unit("weather", day)
    return {
        "wet": w > 0.6,                               # about 40 % of days have showers
        "heavy": w > 0.9,
        "cloud": 0.15 + 0.7 * _unit("cloud", day),
        "temp_shift": -1.6 + 3.2 * _unit("tshift", day),
    }


def _rain_mm(index: int) -> float:
    """Rain that fell in one 30-minute slot (village wide)."""
    local = slot_time(index).astimezone(WIB)
    day = local.strftime("%Y-%m-%d")
    wx = _day_weather(day)
    hour = local.hour + local.minute / 60
    if not wx["wet"]:
        return 0.0
    # Showers peak in the afternoon; a little rain is possible in the evening and early morning.
    chance = 0.55 if 13 <= hour < 18 else 0.25 if 18 <= hour < 21 or 4 <= hour < 7 else 0.04
    if _unit("rain", index) > chance:
        return 0.0
    amount = 0.4 + 4.5 * _unit("amount", index) ** 1.6
    return round(amount * (2.2 if wx["heavy"] else 1.0), 1)


def reading_values(plot_id: uuid.UUID, elevation_m: int | None, at: datetime) -> dict:
    """All sensor values of one plot at one moment (rounded like a real device would report them)."""
    index = _slot_index(at)
    prof = profile(plot_id, elevation_m)
    local = slot_time(index).astimezone(WIB)
    hour = local.hour + local.minute / 60
    wx = _day_weather(local.strftime("%Y-%m-%d"))
    jitter = lambda name, spread: (_unit("noise", plot_id, name, index) - 0.5) * 2 * spread  # noqa: E731

    rain = _rain_mm(index)
    recent = sum(_rain_mm(index - k) * math.exp(-k / 6) for k in range(0, 24))              # last 12 h, fades fast
    soaked = sum(_rain_mm(index - k) * math.exp(-k / 36) for k in range(0, 96))              # last 2 days, fades slowly

    # Air: coolest around 04:30, warmest around 14:00.
    base = 27.0 - 0.0065 * prof["elevation"] + prof["temp_offset"] + wx["temp_shift"]
    day_wave = math.sin(2 * math.pi * (hour - 9.25) / 24)
    air_t = base + 3.8 * day_wave - (1.2 if rain > 0 else 0) + jitter("air_t", 0.25)
    humidity = 86 - 2.4 * (air_t - 18) + (8 if recent > 1 else 0) + 4 * wx["cloud"] - (0 if wx["wet"] else 7) + jitter("hum", 1.5)
    humidity = min(99.0, max(38.0, humidity))

    # Soil: temperature follows the air a few hours late; moisture is the plot's base plus rain, minus drying.
    lagged = base + 3.8 * math.sin(2 * math.pi * (hour - 12.5) / 24)
    soil_t = lagged - 1.0 + jitter("soil_t", 0.15)
    dry_out = 0.9 * max(0.0, day_wave) * (1.0 - 0.5 * wx["cloud"])
    moisture = prof["moisture_base"] + (1.5 * recent + 0.45 * soaked) / prof["drain"] ** 1.5 - 6 * dry_out + jitter("moist", 0.6)
    moisture = min(96.0, max(8.0, moisture))

    ph = prof["ph"] - 0.02 * min(soaked, 10) + jitter("ph", 0.03)
    ec = max(0.1, prof["ec"] - 0.03 * min(soaked, 15) + jitter("ec", 0.04))

    # Light: a sun curve between 06:00 and 18:00, cut by cloud and rain.
    sun = max(0.0, math.sin(math.pi * (hour - 6) / 12)) if 6 <= hour <= 18 else 0.0
    light = 95000 * sun * (1 - 0.8 * wx["cloud"]) * (0.25 if recent > 1.5 else 1.0) * (1 + jitter("light", 0.05))

    return {
        "soil_moisture_pct": round(moisture, 1), "soil_temperature_c": round(soil_t, 1), "soil_ph": round(ph, 2),
        "soil_ec_ms_cm": round(ec, 2), "air_temperature_c": round(air_t, 1), "air_humidity_pct": round(humidity, 1),
        "rainfall_mm": round(rain, 1), "light_lux": round(max(0.0, light), -2),
    }


def device_id_for(plot_id: uuid.UUID) -> str:
    return f"sim-{str(plot_id)[:8]}"


def is_simulated(reading: SensorReading | None) -> bool:
    return bool(reading and reading.device_id and reading.device_id.startswith("sim-"))


def ensure_readings(db: Session, plot: Plot, now: datetime | None = None) -> int:
    """Add the simulated readings that a real device would have sent since the last one. Returns how many.

    A plot with no readings gets the last 48 hours at once, so the dashboard and the charts are full on first open.
    Does nothing when SENSOR_SIMULATION is off. Real readings are never touched.
    """
    if get_settings().sensor_simulation != "on":
        return 0
    now = now or datetime.now(timezone.utc)
    newest = _slot_index(now)
    last = db.scalars(
        select(SensorReading.recorded_at).where(SensorReading.plot_id == plot.id).order_by(SensorReading.recorded_at.desc()).limit(1)
    ).first()
    first = max(newest - MAX_BACKFILL_SLOTS + 1, (_slot_index(last) + 1) if last else newest - MAX_BACKFILL_SLOTS + 1)
    if first > newest:
        return 0
    for idx in range(first, newest + 1):
        t = slot_time(idx)
        db.add(SensorReading(plot_id=plot.id, device_id=device_id_for(plot.id), recorded_at=t,
                             **reading_values(plot.id, plot.elevation_mdpl, t)))
    db.commit()
    return newest - first + 1
