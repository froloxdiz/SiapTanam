# How to run Siap Tanam (Increments 1 to 4)

Siap Tanam is a plot registration app with soil photo analysis, a sensor dashboard, crop suitability and planting advice. It has three parts that run at the same time:

| Part | Tool | Address |
|---|---|---|
| Database | PostgreSQL 16 | `localhost:5432` |
| Backend (API) | Python, FastAPI | http://localhost:8000 |
| Frontend (website) | Node.js, React, Vite | http://localhost:5173 |

You will open three or four terminal windows, one per part. Keep each one open while you use the app.

---

## Step 0. Install the prerequisites (once)

| Tool | Version | Check it with |
|---|---|---|
| Python | 3.11 or newer | `python --version` |
| Node.js (includes npm) | 18 or newer | `node --version` and `npm --version` |
| Docker Desktop (easiest way to get the database) | any recent version | `docker --version` |

If you do not want Docker, install PostgreSQL 16 yourself and use Option B in Step 2.

On Windows, use PowerShell. On Mac or Linux, use the terminal. Where the commands differ, both are shown.

---

## Step 1. Unzip the project

Unzip `siap-tanam.zip`. You get one folder called `siap-tanam`. Open a terminal inside it:

```
cd siap-tanam
```

Inside you should see `backend`, `frontend`, `scripts`, `docker-compose.yml` and `.env.example`.

---

## Step 2. Start the database

### Option A: Docker (recommended)

Start Docker Desktop first, then, from the `siap-tanam` folder:

```
docker compose up -d db
```

Check that it is running:

```
docker compose ps
```

The `db` service should say `running`. It creates the user `siap`, password `siap` and database `siap_tanam` for you. Leave it running.

### Option B: PostgreSQL you installed yourself

```
psql -U postgres -c "CREATE USER siap WITH PASSWORD 'siap';"
psql -U postgres -c "CREATE DATABASE siap_tanam OWNER siap;"
```

---

## Step 3. Set up and start the backend

Open a **new terminal** in the `siap-tanam` folder.

**3.1 Create the settings file.** The file must sit in the project root (next to `docker-compose.yml`), not inside `backend`.

Mac or Linux:
```
cp .env.example .env
```
Windows PowerShell:
```
Copy-Item .env.example .env
```

The defaults already match the database from Step 2, so you do not need to edit anything.

**3.2 Go into the backend folder and create a virtual environment.**

Mac or Linux:
```
cd backend
python3 -m venv .venv
source .venv/bin/activate
```
Windows PowerShell:
```
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
```

If Windows blocks the activate script, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then try again. When it works, the line starts with `(.venv)`.

**3.3 Install the Python packages.**

```
pip install -r requirements.txt
```

**3.4 Create the database tables.**

```
alembic upgrade head
```

You should see seven `Running upgrade` lines, the last one ending in `0007`. (If you already ran the earlier version, you will see only the new `0006 -> 0007` line: your data stays.)

**3.4b Fill the crop table.** Increments 3 and 4 score plots against 7 seeded crops. Go up one folder, run the seed script, then come back (it is safe to run again):

```
cd ..
python scripts/seed_crop_profiles.py
cd backend
```

You should see `crop_profiles: 7 inserted, 0 updated.`

**3.5 Start the API.**

```
uvicorn app.main:app --reload --port 8000
```

Leave this terminal open. Check it works by opening these in your browser:

- http://localhost:8000/api/health should show a short "ok" message.
- http://localhost:8000/docs shows the interactive API documentation.

---

## Step 4. Start the frontend

Open **another new terminal** in the `siap-tanam` folder.

```
cd frontend
npm install
npm run dev
```

`npm install` takes a minute the first time. When `npm run dev` is ready it prints `Local: http://localhost:5173/`. Open **http://localhost:5173** in your browser.

If you ever change the API address, copy `frontend/.env.example` to `frontend/.env` and edit `VITE_API_BASE_URL`, then restart `npm run dev`. By default it already points to `http://localhost:8000`.

---

## Step 5. Use the app

1. In the website, register a plot: enter a name, area in m², water source, and optionally a soil photo (JPEG, PNG or WebP, up to 5 MB).
2. Open the plot to see its dashboard.
3. The plot page shows simulated sensor values at once. If it shows "Belum ada data sensor", check that `SENSOR_SIMULATION=on` in `.env` and restart the backend.

Photos are saved in the `media` folder in the project root and shown through the API.

---

## Step 6. Sensor data (nothing to run)

There is no IoT hardware yet, so the server creates simulated sensor readings itself (`SENSOR_SIMULATION=on` in `.env`, the default). When you register a plot it gets 48 hours of readings straight away (one per 30 minutes), and the plot page keeps them up to date. The values differ from plot to plot and change through the day, with some rainy days. They are marked "Data simulasi" in the app. When real sensors are installed, set `SENSOR_SIMULATION=off`.

The old script below is optional. You only need it to send readings from outside the server. It needs only Python and no extra packages. Register at least one plot first.

Open **another new terminal** in the `siap-tanam` folder (no virtual environment needed). On Mac or Linux use `python3` if `python` does not work.

All plots, one reading every 10 seconds, until you press `Ctrl+C`:
```
python scripts/simulate_sensors.py
```

One plot, every 5 seconds (copy the plot ID from the plot's page or from `http://localhost:8000/api/plots`):
```
python scripts/simulate_sensors.py --plot-id PASTE-THE-UUID-HERE --interval 5
```

Fill 48 hours of history first, then send 5 live readings:
```
python scripts/simulate_sensors.py --backfill-hours 48 --count 5
```

Refresh the dashboard to see the readings. If your API runs on another address, set `API_BASE_URL` in the terminal first, or pass `--api http://host:port`. The simulator does not read the `.env` file.

---

## Step 7. Run the tests (optional)

The tests use a separate database so they never touch your real data.

Create it once.

With Docker:
```
docker compose exec db psql -U siap -d siap_tanam -c "CREATE DATABASE siap_tanam_test OWNER siap;"
```
With your own PostgreSQL:
```
psql -U postgres -c "CREATE DATABASE siap_tanam_test OWNER siap;"
```

Then, in the terminal where the backend virtual environment is active:
```
cd backend
python -m pytest -q
```

All tests should pass.

---

## Step 8. Quick check without the website (optional)

Mac or Linux (Windows: use Git Bash, WSL, or the `/docs` page instead):

```
B=http://localhost:8000
curl $B/api/health
curl -F name="Kebun Atas" -F area_m2=1200 -F water_source=irigasi -F photo=@soil.jpg $B/api/plots
curl $B/api/plots
```

---

## Stopping and starting again

- Stop the backend, frontend or simulator with `Ctrl+C` in its terminal.
- Stop the database with `docker compose stop db` (your data is kept). `docker compose down -v` deletes the data too.
- Next time you only need: `docker compose up -d db`, then in `backend` activate the venv and run `uvicorn app.main:app --reload --port 8000`, then in `frontend` run `npm run dev`. Steps 3.1, 3.3, 3.4 and `npm install` are not repeated unless the code changes.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `connection refused` on port 5432, or `alembic upgrade head` fails | The database is not running. Start Docker Desktop and run `docker compose up -d db`. |
| Port 5432 is already in use | Another PostgreSQL is running. Stop it, or use it (Option B) and make sure the user `siap` and database `siap_tanam` exist. |
| `password authentication failed for user "siap"` | Your `.env` `DATABASE_URL` does not match the database user and password. Fix `.env` and restart the backend. |
| `.env` changes are ignored | The file must be in the project root, named exactly `.env`, not in `backend`. Restart the backend after editing. |
| Website loads but shows a network or CORS error | The backend is not running, or the website is not on `http://localhost:5173`. Check `ALLOWED_ORIGINS` in `.env` and restart the backend. |
| Port 8000 or 5173 already in use | Use another port, e.g. `--port 8001` for uvicorn (then set `VITE_API_BASE_URL` in `frontend/.env` to match and restart the frontend). |
| `pip` or `python` not found | Reinstall Python and tick "Add Python to PATH", or use `python3` / `pip3`. |
| Photo upload rejected | Only JPEG, PNG or WebP up to 5 MB are accepted (error 415 for the wrong type, 413 for too large). |
| Simulator says no plots found | Register a plot in the website first. |

---

## Optional: store photos in S3 instead of the local folder

Fill in `S3_BUCKET` and the other `S3_*` values in `.env` (works with AWS S3, MinIO, Cloudflare R2 or Supabase Storage), then restart the backend. With `S3_BUCKET` empty, photos stay in the local `media` folder.

## Not included yet

Two trained models are used, both from your Colab notebooks:

- **Soil photo** (`models/soil_model.onnx`, made from your `soil_model.keras`; 4 classes: Alluvial, Black, Clay, Red). It needs no TensorFlow: `pip install -r requirements.txt` installs onnxruntime.
- **Crop model** (`models/crop_model.joblib` + `crop_model_meta.json`; RandomForest, 15 vegetables). It needs `scikit-learn==1.6.1` (the version it was saved with) and `joblib`, which `requirements.txt` installs. It carries 30% of the crop suitability score; the other 70% is the rule table. Only 7 of the 15 crops have a growing guide, so the other 8 appear only as "model picks".

**Say this in the report:** the crop model's 100% is accuracy on the held-out part of a public dataset. It does not predict how it would perform in Cibodas. The model learned the dataset's value bands, not how farming works, and it has not been tested on a real Cibodas plot. The app shows this on the crop suitability screen.

**Check the rainfall value.** The model needs a Rainfall input that no sensor measures, and the dataset's unit is not documented. The app assumes mm per year (`CROP_MODEL_RAINFALL_MM=2000` in `.env`, shown on screen). Check how your dataset defines Rainfall and change the value if needed. At 2,000 mm the model favours tomato for almost every plot.

The crop ranges in the rule table are approximate reference values: check them with a penyuluh pertanian before real use.

Check the model is found: open http://localhost:8000/api/health and look for `"soil_model": "onnx:soil_model.onnx"`. If it says `missing`, the `models` folder (next to `backend`) is not complete. To run the `.keras` file itself, run `pip install tensorflow` and set `SOIL_MODEL_BACKEND=keras` in `.env`.

To try the new screens: open a plot (its sensor values are already there), add a soil photo, then press **Lihat analisis dan saran** on the plot page. To delete a photo, press **Hapus** under it on the plot page, or **Hapus foto ini** on the analysis screen. If you see "Tabel tanaman masih kosong", run step 3.4b.
