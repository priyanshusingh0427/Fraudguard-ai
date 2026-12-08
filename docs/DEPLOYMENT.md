# Deployment guide

FraudGuard AI has two deployable parts:

| Part | What it is | Suggested host |
|------|------------|----------------|
| API (`backend/`) | FastAPI + model, Docker image built from the repo root | Render (Docker web service) |
| Web UI (`frontend/`) | Static Vite build | Vercel |

> **Live demo:** _not deployed yet. Add the URLs here once they exist._

Every environment variable mentioned below is described in [CONFIGURATION.md](CONFIGURATION.md).

---

## 1. Local development

### Prerequisites

- Python 3.12 or 3.13
- Node.js 22+
- (Optional) Docker Desktop / Docker Engine

### Linux / macOS

```bash
git clone https://github.com/<your-user>/fraudguard-ai.git
cd fraudguard-ai
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-ml.txt -r requirements-dev.txt
cp .env.example .env

# Real data (see data/README.md), then train:
python -m ml.train
# ...or, with no dataset, a clearly labelled demo model on synthetic data:
python -m ml.train --profile demo

cd backend && uvicorn app.main:app --reload --port 8000
# new terminal
cd frontend && npm ci && npm run dev
```

### Windows (PowerShell)

```powershell
git clone https://github.com/<your-user>/fraudguard-ai.git
cd fraudguard-ai
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-ml.txt -r requirements-dev.txt
Copy-Item .env.example .env

python -m ml.train            # or: python -m ml.train --profile demo

cd backend; uvicorn app.main:app --reload --port 8000
# new terminal
cd frontend; npm ci; npm run dev
```

If PowerShell blocks the activation script, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

Open <http://localhost:5173>. The Vite dev server proxies `/api` to `http://localhost:8000`.

---

## 2. Docker Compose (whole stack)

```bash
docker compose up --build
```

- UI: <http://localhost:8080> (nginx serves the build and proxies `/api` to the API container)
- API: <http://localhost:8000/docs>

The image contains the committed model in `models/` and the synthetic sample data. If `data/raw/creditcard.csv`
exists on the host it is mounted read-only and the real transactions appear in the app; otherwise the app shows
synthetic data only (clearly labelled).

PostgreSQL instead of SQLite:

```bash
export DATABASE_URL=postgresql+psycopg2://fraudguard:change-me-locally@postgres:5432/fraudguard
docker compose --profile postgres up --build
```

PowerShell: `$env:DATABASE_URL="postgresql+psycopg2://fraudguard:change-me-locally@postgres:5432/fraudguard"`.

---

## 3. API on Render

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, pick the repo. Render reads `render.yaml` and creates `fraudguard-api`
   (Docker, health check `/api/v1/health`).
3. Set environment variables in the Render dashboard:
   - `CORS_ORIGINS` = your Vercel URL, e.g. `https://fraudguard-ai.vercel.app` (comma-separate several)
   - optional `DATABASE_URL` = a Render PostgreSQL *internal* connection string. `postgres://` URLs are accepted
     and normalised automatically. Without it, SQLite is used on the container's ephemeral disk, so prediction
     history resets on every redeploy.
   - optional `GITHUB_REPO_URL` to show the repo link in the sidebar
4. Deploy, then open `https://<service>.onrender.com/docs`.

Notes:

- The Kaggle CSV is **not** in the image. On Render the app runs with the committed real-data model, its stored
  evaluation results, and the synthetic dataset for browsing. To browse real transactions, attach a Render disk and
  set `KAGGLE_DATA_PATH` to the CSV on it.
- The free plan sleeps after inactivity; the first request after sleep can take ~30–60 s while the model loads.

## 4. Web UI on Vercel

1. **New Project → Import** the GitHub repo.
2. **Root Directory:** `frontend`. Framework preset: Vite (also set in `frontend/vercel.json`).
3. Environment variable: `VITE_API_BASE_URL` = `https://<service>.onrender.com` (no trailing slash, no `/api`).
4. Deploy. `vercel.json` rewrites unknown paths to `index.html` so deep links and the custom 404 page work.

Using the CLI instead:

```bash
npm i -g vercel
cd frontend
vercel link
vercel env add VITE_API_BASE_URL production
vercel --prod
```

## 5. After deploying

- Add the Vercel URL to Render's `CORS_ORIGINS` and redeploy the API.
- Visit **Settings → System status** in the app to confirm the API, database and model are healthy.
- Replace the "Live demo" placeholder in `README.md` and in this file with the real URLs.

## 6. Production checklist

- [ ] `ENVIRONMENT=production` so the health endpoint and Settings page report it
- [ ] `CORS_ORIGINS` lists only your real frontend origins
- [ ] `ALLOW_HISTORY_DELETE=false` if the demo is public and you want to keep history
- [ ] Managed PostgreSQL configured if history should persist
- [ ] Model in `models/` was trained by you (the loader verifies its SHA-256, but only load files you trust)
- [ ] No `.env`, tokens or `data/raw/` in git (`git status --ignored` to check)
