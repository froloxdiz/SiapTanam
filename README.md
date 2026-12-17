# 🌱 Siap Tanam

**Know your soil. Pick the right crop. Plant at the right time.**

*Siap tanam* means "ready to plant". Siap Tanam is a web app for vegetable farmers in Desa Cibodas, a highland
farming village. It answers the question every season starts with: **what should I plant on this plot, and when?**

Today that choice usually rests on habit and guesswork. Siap Tanam combines three sources of evidence instead: a
photo of the soil, readings from sensors in the field, and facts about the plot itself. From these it gives a clear,
explained recommendation, in Indonesian or English, on a phone or a laptop.

## How it works

1. **📍 Register a plot:** its name, location, size (m², *tumbak* or hectares), the previous crop and the water source.
2. **📷 Take a photo of the soil:** a trained image model (MobileNetV2) recognises the soil type (alluvial, black,
   clay or red) and says how sure it is.
3. **📡 Read the field:** soil moisture, soil temperature, pH, air temperature, humidity, light and rainfall,
   shown on a live dashboard with history charts.
4. **🥬 Rank the crops:** each vegetable gets a 0–100 match score for this plot, so you see what fits best and why.
5. **🗓️ Get a planting plan:** the best crop, the planting window, the water, fertiliser and seed it needs for
   your plot's size, and the reasons behind the advice.
6. **⚠️ Watch for warnings:** clear flags for fertiliser, water and land, so problems are caught before planting.

## What makes it useful

- **It explains itself.** Every score and recommendation comes with its reasons, in plain language a farmer can
  check against what they see in the field.
- **It's honest about uncertainty.** A blurry or unclear soil photo triggers a "take it again" warning instead of
  a confident wrong answer, and sample data is always labelled as such.
- **It's built for the field.** It works on a phone first, with large buttons, local units like *tumbak*, and
  Indonesian by default. On a laptop it opens up into a full desktop layout.
- **Rules first, AI second.** The crop ranking rests on agronomy rules, with a machine-learning model adding a
  second opinion. The final call stays with the farmer and the *penyuluh pertanian* (agricultural extension officer).

> **Current status:** a working prototype. The sensors are simulated until the IoT hardware is installed, and the
> crop reference values are approximate and still need confirming by a penyuluh pertanian before real use.

---

## For developers

The rest of this README explains how the app is built and how to run it. Step-by-step setup is also in
[HOW_TO_RUN.md](HOW_TO_RUN.md).

**Soil photo analysis (Increment 3) uses your trained model.** The photo is classified by the MobileNetV2 model you
trained in Colab (`models/soil_model.keras`, classes in `models/soil_labels.json`): Alluvial soil, Black Soil, Clay soil,
Red soil. The server runs the same weights as `models/soil_model.onnx` with onnxruntime, so it needs no TensorFlow.
The result screen shows the class, the confidence, the probability of every class and the sensor moisture.
Photo results are stored with `is_sample_data = false`.

**Crop suitability and the recommendation (Increments 3b and 4) are rule-based, not machine learning.** Crops are scored
against the ranges in the seeded `crop_profiles` table (7 crops, approximate reference values in `backend/app/crop_seed.py`:
confirm them with a penyuluh pertanian before real use), using the latest sensor values, the soil class from the photo
and the plot elevation. Every sentence comes from a template (Indonesian and English).

Soil class -> soil key used by the rules: Alluvial -> `aluvial`, Black Soil -> `tanah_hitam`, Clay soil -> `liat`,
Red soil -> `tanah_merah`. How well each class suits each crop is in `backend/app/scoring.py` (`_AFFINITY`): these are
approximate agronomy rules, not measurements. The model only knows these four classes and always picks one, even for a
photo that is not soil, so a low confidence (below 65%) shows a "take the photo again" warning.

Stack: React + Vite + Tailwind CSS 4, FastAPI, SQLAlchemy + Alembic, PostgreSQL 16, S3 compatible photo storage
with a local disk fallback.

The screens follow the Google Stitch design (mobile first, bottom navigation: Lahan,
Data lahan, Saran; on screens 1024 px and wider a top bar replaces the bottom navigation). The website is in Indonesian by default, with an ID / EN switch in the header. The choice is
remembered.

Screens and routes (hash router, `frontend/src/App.jsx`; screen files in `frontend/src/screens/`):

| Screen | Route |
|---|---|
| Landing page (first visit) | `#/welcome` |
| Lahan Saya | `#/` |
| Daftarkan lahan | `#/new` |
| Lahan sudah tersimpan | `#/plots/:id/saved` |
| Foto tanah (take, check, saved) | `#/plots/:id/photo` |
| Pilih lahan (Data lahan tab) | `#/data` |
| Data lahan | `#/plots/:id` |
| Hasil analisis foto | `#/plots/:id/analysis` |
| Pilih lahan (Saran tab) | `#/advice` |
| Kecocokan tanaman | `#/plots/:id/suitability` |
| Rekomendasi tanam | `#/plots/:id/recommendation` |
| Peringatan | `#/plots/:id/warnings` |

## Folder layout

    backend/    FastAPI app, Alembic migrations, tests
    frontend/   React + Tailwind app
    models/     soil_model.keras, soil_model.onnx, soil_labels.json (your trained soil photo model)
    scripts/    simulate_sensors.py, seed_crop_profiles.py, export_onnx.py
    .env.example, docker-compose.yml (optional Postgres)

## 1. Database

Option A, Docker:

    docker compose up -d db

Option B, an existing PostgreSQL 16 server:

    psql -U postgres -c "CREATE USER siap WITH PASSWORD 'siap';"
    psql -U postgres -c "CREATE DATABASE siap_tanam OWNER siap;"

## 2. Backend

    cp .env.example .env
    cd backend
    python -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    alembic upgrade head                      # create the tables (migrations 0001 to 0007)
    cd ..
    python scripts/seed_crop_profiles.py      # fill crop_profiles with the 7 crops (safe to repeat)
    cd backend
    uvicorn app.main:app --reload --port 8000

API docs: http://localhost:8000/docs . Health check: http://localhost:8000/api/health

Open the website at http://localhost:5173 (use `localhost`, not `127.0.0.1`, because of CORS).

## 3. Frontend

    cd frontend
    npm install
    npm run dev                               # http://localhost:5173
    npm run check:i18n                        # optional: ID and EN texts have the same keys

### Languages (ID / EN)

All texts live in `frontend/src/dictionaries.js`, one object per language. To add or change a text, edit both
`id` and `en` with the same key, then run `npm run check:i18n`. Components read texts with `t("key")`.
Server error messages are translated from the stable `code` field of the API error.

## 4. Sensor data (simulated until there is IoT hardware)

By default (`SENSOR_SIMULATION=on`) the server creates the sensor readings itself, so a plot has values the moment it
exists: a new plot is filled with the last 48 hours (one reading per 30 minutes, like a real device), and opening the
plot page or scoring crops brings the data up to date. Real devices are not affected: they keep posting to
`POST /api/readings`, and simulated rows are the ones with `device_id` starting `sim-`. When real sensors arrive, set
`SENSOR_SIMULATION=off` in `.env`.

The values (`backend/app/simulator.py`) are a repeatable function of the plot and the clock, and they vary:
between plots (each has its own soil pH, wetness, conductivity and temperature offset, and air temperature falls
about 6.5 °C per 1,000 m of elevation), through the day (air temperature, humidity and light follow the sun), and
with the weather (about 40 % of days have showers, mostly in the afternoon; rain wets the soil, lowers light and dries
out over the next hours).

The older stand-alone script still works if you want to send readings from outside the server:

    python scripts/simulate_sensors.py                               # all plots, every 10 s, until Ctrl+C
    python scripts/simulate_sensors.py --plot-id <uuid> --interval 5
    python scripts/simulate_sensors.py --backfill-hours 48 --count 5 # fill history first, then 5 live readings

## 5. Photo storage

By default photos are saved in `./media` and served by the API at `/media/...`. To use S3 compatible storage
(AWS S3, MinIO, Cloudflare R2, Supabase Storage) set `S3_BUCKET` and the other `S3_*` values in `.env`.
Leave `S3_ENDPOINT_URL` empty for AWS. Without `S3_PUBLIC_BASE_URL` the API returns temporary signed links.

## 6. Tests

    cd backend
    psql -U postgres -c "CREATE DATABASE siap_tanam_test OWNER siap;"   # once (Docker: docker compose exec db psql -U siap -d siap_tanam -c "CREATE DATABASE siap_tanam_test OWNER siap;")
    python -m pytest -q

## 7. Quick curl checks

    B=http://localhost:8000
    curl $B/api/health
    curl -F name="Kebun Atas" -F area_m2=1200 -F elevation_mdpl=1250 -F water_source=irigasi -F photo=@soil.jpg $B/api/plots
    curl $B/api/plots
    ID=<id from the response>
    curl $B/api/plots/$ID
    curl -X PATCH $B/api/plots/$ID -H 'Content-Type: application/json' -d '{"elevation_mdpl": 1300}'
    curl -F photo=@soil.jpg $B/api/plots/$ID/photos        # add one more soil photo
    curl $B/api/plots/$ID/photos
    curl -X POST $B/api/readings -H 'Content-Type: application/json' \
         -d "{\"plot_id\":\"$ID\",\"soil_moisture_pct\":65,\"soil_ph\":6.2,\"soil_temperature_c\":19.4}"
    curl $B/api/plots/$ID/readings/latest
    curl "$B/api/plots/$ID/readings?limit=20"

Increment 3 and 4 (needs the crop seed and at least one photo):

    curl $B/api/crops                                                # the 7 seeded crops
    curl -X POST $B/api/plots/$ID/soil-analysis                      # 4a, the photo model classifies the newest photo
    curl $B/api/plots/$ID/soil-analysis/latest
    curl -X POST $B/api/plots/$ID/suitability                        # 4b, ranks all 7 crops
    curl $B/api/plots/$ID/suitability/latest
    curl -X POST $B/api/plots/$ID/recommendations \
         -H 'Content-Type: application/json' -d '{"rainfall": "cukup"}'   # 5a and 5b; body is optional
    curl $B/api/plots/$ID/recommendations/latest
    curl -X DELETE $B/api/plots/$ID/photos/<photo id>                # 204; also removes what was built on that photo

Expected errors: 415 wrong photo type, 413 photo over 5 MB, 422 invalid input, 404 unknown plot,
409 `photo_required` (analysis without a photo), 409 `no_inputs` (nothing to score),
409 `suitability_required` (recommendation before suitability), 409 `crop_profiles_empty` (seed not run),
503 `model_unavailable` (soil model files missing), 404 `photo_not_found` / `plot_not_found` (delete).
All errors use the shape
{"detail": {"message": "...", "code": "photo_type", "errors": [{"field": "...", "message": "...", "code": "..."}]}}.

## Endpoints

    POST  /api/plots                          multipart form (name, village, landmark, area_m2, elevation_mdpl, ...), photo optional
    GET   /api/plots                          includes photo_count, the newest photo_url, latest_reading
                                             (moisture, soil temperature, pH, is_simulated) and latest_recommendation
                                             (top crop, score, tier, planting start, risk, warning_count) per plot
    GET   /api/plots/{id}
    PATCH /api/plots/{id}                     JSON, only the fields you send change
    POST  /api/plots/{id}/photos              multipart, field "photo"
    GET   /api/plots/{id}/photos              newest first
    DELETE /api/plots/{id}                    204; deletes the plot with its photos, readings, analyses and recommendations
    DELETE /api/plots/{id}/photos/{photo_id}  204; deletes the file, its soil analysis and what was built on it
    POST  /api/readings                       JSON, 404 if plot_id does not exist
    GET   /api/plots/{id}/readings/latest
    GET   /api/plots/{id}/readings            ?limit=200&since=...&until=...
    GET   /api/crops                          seeded crop reference table
    POST  /api/plots/{id}/soil-analysis       classify the newest photo with the soil model (409 if no photo)
    GET   /api/plots/{id}/soil-analysis/latest
    POST  /api/plots/{id}/suitability         score and rank all crops (409 if nothing to score)
    GET   /api/plots/{id}/suitability/latest
    POST  /api/plots/{id}/recommendations     optional JSON {"rainfall": "kering|cukup|lebat", "as_of": "YYYY-MM-DD"}
    GET   /api/plots/{id}/recommendations/latest

## How Increments 3 and 4 decide

- **Soil analysis:** `backend/app/soil_model.py` runs the trained model; `backend/app/scoring.py` maps its class to a
  soil key. Soil type and confidence come from the model. Colour and texture are the typical ones for that class. The
  moisture line follows the latest sensor reading ("no sensor data yet" if there is none).
- **Suitability:** rule-based; weighted mean of five factors: pH 20%, moisture 25%, temperature 25%, soil type 15%,
  elevation 15%. A factor with no value (for example no elevation) is skipped and the other weights are
  re-normalized. Temperature uses soil temperature, or air temperature when there is none. Tiers: 80 or more
  Sangat cocok, 65 to 79 Cocok, 50 to 64 Cukup, below 50 Kurang cocok.
- **Recommendation:** `backend/app/recommend.py`. The top crop's ranges are compared with the plot's actual
  values to write the reasons and warnings. Rainfall is a flag (`kering`, `cukup`, `lebat`), taken from the request
  or from `DEFAULT_RAINFALL`; it is an assumption, not a weather forecast. Planting starts on the next Monday
  (one week later when rain is `lebat`) and the window is 14 days. Water, fertilizer and seed amounts are scaled
  to the plot area from the crop's planning rates.
- To change a crop's ranges, edit `backend/app/crop_seed.py` and run `python scripts/seed_crop_profiles.py` again.


## Crop model (Colab, 15 vegetables)

`models/crop_model.joblib` and `models/crop_model_meta.json` come from the Colab notebook (scikit-learn 1.6.1
RandomForest, features Temperature, Humidity, pH, Rainfall, 15 vegetable classes, trained on the public Kaggle
"Crop Recommendation Dataset"). `backend/app/crop_model.py` loads it; `_crop_model_blend` in
`backend/app/routers/analysis.py` blends it into the suitability score:

    final score = 0.7 x rule score + 0.3 x (model probability of the crop / highest probability of all 15 crops) x 100

The weight is `CROP_MODEL_WEIGHT`. The model gets air temperature, air humidity and soil pH from the latest sensor
reading. Without them, or outside the training ranges, the ranking falls back to rules only and says why.
Only 7 of the 15 crops have a growing guide (Cabbage, Carrot, Tomato, Green Chillies, Potato, Onion, French Beans); the
other 8 appear only in the "model picks" list. The result is stored in `inputs.model` of the suitability run.

**What the accuracy means.** The model's 100% is accuracy on the held-out part of a public dataset (5-fold
cross-validation 99.9%). It does not predict how the model would perform in Cibodas. Probing the model shows it has
learned the dataset's value bands, not how farming works: it is very confident inside a band and flips to another crop
at the band edge. That is why it only carries 30% of the score and the rules carry the rest. It has not been tested
on any real Cibodas plot. Use this wording in the report.

**Rainfall is an assumption.** The model needs a Rainfall value but no sensor measures it, and the dataset's unit is
not documented. The app assumes annual rainfall in mm and uses `CROP_MODEL_RAINFALL_MM=2000` (shown on the screen).
At 2,000 mm the model favours tomato for almost every plot, so check the dataset's definition of Rainfall and set the
value you can justify. `CROP_MODEL_MODE=off` turns the model off.

## Soil photo model

Check that the server found it: http://localhost:8000/api/health shows `"soil_model": "onnx:soil_model.onnx"`
(or `"missing"` if the files are not in `models/`).

- Replace the model after retraining: put the new `soil_model.keras` and `soil_labels.json` in `models/`, then run
  `pip install tensorflow tf2onnx onnx onnxscript` and `python scripts/export_onnx.py` to make a new `soil_model.onnx`.
  The labels must be in the same order as the model's output (alphabetical folder order in Keras).
- To run the `.keras` file directly instead of ONNX: `pip install tensorflow` and set `SOIL_MODEL_BACKEND=keras` in `.env`.
- The model expects an RGB photo at 224 x 224 with raw 0-255 pixels (its first layer rescales to -1..1). The server resizes
  the photo and corrects the phone rotation before prediction.
- `SOIL_ANALYSIS_MODE=sample` brings back the old rule-based demo (no AI, marked as sample data). Use it only in development.

## Deleting a photo

On the plot page (Data lahan) press "Hapus" under a photo, or press "Hapus foto ini" on the photo analysis screen.
The file is removed from storage, and so are the soil analysis made from that photo and the crop suitability result and
recommendation that were built on it, because they describe a photo that no longer exists. Sensor readings and the plot stay.
API: `DELETE /api/plots/{plot_id}/photos/{photo_id}` (204).

## Deleting a plot

On the plot page (Data lahan) press "Hapus lahan ini" under the plot details and confirm. The plot is deleted with
everything recorded for it: photos (and their files in storage), sensor readings, soil analyses, crop suitability
results and recommendations. This cannot be undone. API: `DELETE /api/plots/{plot_id}` (204).
