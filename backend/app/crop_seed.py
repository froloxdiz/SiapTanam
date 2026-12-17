"""Seed data for the crop_profiles table: 7 West Java vegetable crops.

These are RULE-BASED REFERENCE VALUES for a decision support prototype, not agronomic measurements
or a trained model. Ranges are typical textbook values for highland and lowland vegetable growing in
West Java; the input rates (water, fertilizer, seed) are rough planning figures. Both should be checked
with a local penyuluh pertanian (agricultural extension officer) before real use. Every row is marked
`is_reference_value = true` and carries the `source_note` below so the UI can say so.

Soil textures use these keys. A key may be a real soil type the analysis can detect
(lempung, lempung_berpasir, liat, pasir, andosol) or a quality (gembur = crumbly, berdrainase_baik = well
drained) that app/scoring.py maps to the detectable types.

Run `python scripts/seed_crop_profiles.py` after `alembic upgrade head`. It is safe to run again: rows are
matched by `key` and updated.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import CropProfile

SOURCE_NOTE = {
    "id": "Nilai acuan berbasis aturan (perkiraan), bukan hasil model AI. Konfirmasikan dengan penyuluh pertanian.",
    "en": "Rule-based reference values (approximate), not an AI model result. Confirm with an agricultural extension officer.",
}

# Fields: key, name, pH ideal + tolerated max, temperature (°C) ideal + tolerated max, soil moisture (%),
# elevation (mdpl), preferred soil textures (best first), planning rates per week / per 100 m² / per m².
SEED: list[dict] = [
    dict(key="kubis", name="Kubis", ph_min=5.5, ph_max=6.5, ph_tol_max=None,
         temp_min=15, temp_max=24, temp_tol_max=30, moisture_min=60, moisture_max=90,
         elev_min=800, elev_max=2000, soil_textures=["lempung_berpasir", "lempung"],
         water_mm_week=25, fertilizer_kg_100m2=3.0, seed_per_m2=3.0, seed_unit="bibit",
         planting_note={"id": "Semai 3–4 minggu, pindah tanam saat bibit berdaun 4–5 helai.",
                        "en": "Raise seedlings for 3–4 weeks, transplant at 4–5 true leaves."}),
    dict(key="wortel", name="Wortel", ph_min=6.0, ph_max=6.8, ph_tol_max=None,
         temp_min=16, temp_max=22, temp_tol_max=None, moisture_min=60, moisture_max=80,
         elev_min=1000, elev_max=1500, soil_textures=["lempung_berpasir", "gembur"],
         water_mm_week=20, fertilizer_kg_100m2=2.0, seed_per_m2=0.5, seed_unit="gram",
         planting_note={"id": "Tanam biji langsung (tidak dipindah). Jaga tanah gembur dan lembap saat berkecambah.",
                        "en": "Sow seed directly (no transplanting). Keep the soil loose and moist until germination."}),
    dict(key="tomat", name="Tomat", ph_min=5.0, ph_max=6.0, ph_tol_max=None,
         temp_min=24, temp_max=28, temp_tol_max=None, moisture_min=65, moisture_max=80,
         elev_min=200, elev_max=1500, soil_textures=["lempung_berpasir", "gembur"],
         water_mm_week=30, fertilizer_kg_100m2=3.0, seed_per_m2=2.5, seed_unit="bibit",
         planting_note={"id": "Semai 3–4 minggu lalu pindah tanam. Pasang ajir sejak awal.",
                        "en": "Raise seedlings for 3–4 weeks, then transplant. Put stakes in early."}),
    dict(key="cabai", name="Cabai", ph_min=5.5, ph_max=6.8, ph_tol_max=None,
         temp_min=24, temp_max=30, temp_tol_max=None, moisture_min=60, moisture_max=80,
         elev_min=0, elev_max=1400, soil_textures=["lempung", "lempung_berpasir"],
         water_mm_week=25, fertilizer_kg_100m2=3.0, seed_per_m2=2.5, seed_unit="bibit",
         planting_note={"id": "Semai 4–5 minggu lalu pindah tanam. Mulsa membantu menjaga kelembapan.",
                        "en": "Raise seedlings for 4–5 weeks, then transplant. Mulch helps hold moisture."}),
    dict(key="kentang", name="Kentang", ph_min=5.0, ph_max=6.5, ph_tol_max=None,
         temp_min=15, temp_max=22, temp_tol_max=None, moisture_min=65, moisture_max=85,
         elev_min=1000, elev_max=2000, soil_textures=["lempung_berpasir", "andosol"],
         water_mm_week=25, fertilizer_kg_100m2=4.0, seed_per_m2=4.0, seed_unit="umbi",
         planting_note={"id": "Pakai umbi bibit yang sudah bertunas dan buat guludan.",
                        "en": "Use sprouted seed tubers and make ridges."}),
    dict(key="bawang_merah", name="Bawang Merah", ph_min=5.5, ph_max=6.5, ph_tol_max=7.0,
         temp_min=25, temp_max=32, temp_tol_max=None, moisture_min=50, moisture_max=70,
         elev_min=0, elev_max=450, soil_textures=["lempung", "berdrainase_baik"],
         water_mm_week=20, fertilizer_kg_100m2=2.5, seed_per_m2=100.0, seed_unit="gram",
         planting_note={"id": "Tanam umbi bibit. Pastikan drainase baik dan hindari genangan.",
                        "en": "Plant seed bulbs. Make sure drainage is good and avoid standing water."}),
    dict(key="buncis", name="Buncis", ph_min=5.5, ph_max=6.5, ph_tol_max=None,
         temp_min=20, temp_max=25, temp_tol_max=None, moisture_min=60, moisture_max=80,
         elev_min=700, elev_max=1500, soil_textures=["lempung", "gembur"],
         water_mm_week=22, fertilizer_kg_100m2=1.5, seed_per_m2=5.0, seed_unit="gram",
         planting_note={"id": "Tanam biji langsung. Beri ajir untuk tipe merambat.",
                        "en": "Sow seed directly. Give climbing types stakes."}),
]


def seed_crop_profiles(db: Session) -> tuple[int, int]:
    """Insert or update the seeded crops. Returns (inserted, updated)."""
    inserted = updated = 0
    for row in SEED:
        values = {**row, "is_reference_value": True, "source_note": SOURCE_NOTE}
        existing = db.scalars(select(CropProfile).where(CropProfile.key == row["key"])).first()
        if existing is None:
            db.add(CropProfile(**values))
            inserted += 1
        else:
            for k, v in values.items():
                setattr(existing, k, v)
            updated += 1
    db.commit()
    return inserted, updated
