from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .config import get_settings
from .db import engine
from .errors import install_error_handlers
from .routers import analysis, plots, readings, recommendations
from .soil_model import ModelUnavailable, get_soil_model
from .storage import get_storage, uses_local_storage

settings = get_settings()

app = FastAPI(title="Siap Tanam API", version="0.4.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
install_error_handlers(app)

app.include_router(plots.router)
app.include_router(readings.router)
app.include_router(analysis.router)
app.include_router(recommendations.router)

# In local mode the API also serves the uploaded files, so the frontend can show them.
if uses_local_storage():
    app.mount("/media", StaticFiles(directory=get_storage().root), name="media")


@app.get("/api/health", tags=["health"])
def health():
    with engine.connect() as conn:
        conn.execute(text("select 1"))
    return {"status": "ok", "storage": "local" if uses_local_storage() else "s3", "soil_model": _soil_model_status(), "sensor_simulation": settings.sensor_simulation}


def _soil_model_status() -> str:
    """'sample mode', 'onnx:soil_model.onnx' / 'keras:soil_model.keras', or 'missing' (loads the model on first call)."""
    if settings.soil_analysis_mode == "sample":
        return "sample mode"
    try:
        return get_soil_model().name
    except ModelUnavailable:
        return "missing"
