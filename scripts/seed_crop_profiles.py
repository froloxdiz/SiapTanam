#!/usr/bin/env python3
"""Insert or update the 7 seeded crops in the crop_profiles table. Safe to run more than once.

Run it from the project folder with the backend virtualenv active, after `alembic upgrade head`:

    python scripts/seed_crop_profiles.py

The values are rule-based reference values (see backend/app/crop_seed.py), not an AI model.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.crop_seed import seed_crop_profiles  # noqa: E402
from app.db import SessionLocal  # noqa: E402

if __name__ == "__main__":
    with SessionLocal() as db:
        inserted, updated = seed_crop_profiles(db)
    print(f"crop_profiles: {inserted} inserted, {updated} updated.")
