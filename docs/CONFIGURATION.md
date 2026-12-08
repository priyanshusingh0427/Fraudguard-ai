# Configuration reference

FraudGuard AI is configured through environment variables. Nothing secret is needed to run it locally: copy
`.env.example` to `.env` and the defaults work.

## Where values come from

**API (FastAPI).** Settings are read by `backend/app/core/config.py` (pydantic-settings), in this order, first
match wins:

1. Real environment variables (shell, Docker, Render dashboard)
2. `.env` in the repository root
3. `backend/.env`
4. The defaults in the table below

Names are case-insensitive. Unknown variables are ignored.

**Web UI (Vite).** Only variables starting with `VITE_` reach the browser, and they are baked in at **build time**.
Changing `VITE_API_BASE_URL` on Vercel needs a redeploy, not just a restart.

## API variables

| Variable | Default | What it does |
|---|---|---|
| `ENVIRONMENT` | `development` | Label shown by `/api/v1/health` and the Settings page (`development`, `test`, `production`) |
| `LOG_LEVEL` | `INFO` | Python log level |
| `LOG_JSON` | `true` | `true` writes one JSON object per log line (good for Render); `false` writes plain text |
| `DATABASE_URL` | SQLite file at `backend/fraudguard.db` | SQLAlchemy URL. `postgres://` URLs (Render style) are normalised automatically. Parent folders of a SQLite file are created on start-up |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173` | Comma-separated browser origins allowed to call the API. A JSON list also works |
| `MODELS_DIR` | `models` | Folder holding `registry.json` and model versions. Relative paths are resolved from the repository root |
| `MODEL_VERSION` | _(unset)_ | Pin a model version. Unset means the registry's active version |
| `KAGGLE_DATA_PATH` | `data/raw/creditcard.csv` | Real dataset. If the file is missing the app falls back to synthetic data and says so |
| `SYNTHETIC_DATA_PATH` | `data/samples/synthetic_transactions.csv` | Labelled synthetic dataset used in demo mode |
| `LOAD_KAGGLE_DATASET` | `true` | Set `false` to skip loading the real CSV even when it exists (faster start-up) |
| `MAX_UPLOAD_MB` | `5` | Largest CSV accepted for batch prediction |
| `MAX_BATCH_ROWS` | `10000` | Most rows scored in one batch request |
| `MAX_REQUEST_BODY_MB` | `6` | Hard limit on any request body; keep it a little above `MAX_UPLOAD_MB` |
| `MAX_EXPORT_ROWS` | `50000` | Most rows returned by a CSV export |
| `ALLOW_HISTORY_DELETE` | `true` | Allows clearing prediction history from Settings. Set `false` on a public demo |
| `GITHUB_REPO_URL` | _(unset)_ | When set, the sidebar links to the repository |
| `APP_NAME` / `APP_VERSION` | `FraudGuard AI` / `1.0.0` | Shown by `/` and `/api/v1/health` and in the OpenAPI docs. Rarely changed |

Paths in `MODELS_DIR`, `KAGGLE_DATA_PATH` and `SYNTHETIC_DATA_PATH` may be relative; they are resolved from the
repository root, so the API behaves the same whether you start it from the root or from `backend/`.

`DATABASE_URL` is the exception: a relative SQLite path such as `sqlite:///./fraudguard.db` is relative to the
**current working directory**. Leave it unset for local work (the default is an absolute path), or use an absolute
path.

## Web UI variables

| Variable | Default | What it does |
|---|---|---|
| `VITE_API_BASE_URL` | _(empty)_ | Base URL of the API, without a trailing slash and without `/api`. Empty means same origin: the Vite dev server and the Docker nginx image both proxy `/api` to the API |

## Docker Compose

`docker-compose.yml` reads these from your shell or a root `.env` file:

| Variable | Default in compose |
|---|---|
| `DATABASE_URL` | `sqlite:////app/var/fraudguard.db` (kept in the `api-data` volume) |
| `CORS_ORIGINS` | `http://localhost:8080` |
| `GITHUB_REPO_URL` | _(empty)_ |
| `POSTGRES_PASSWORD` | `change-me-locally` (only with `--profile postgres`) |

## Typical setups

**Local development:** no `.env` changes needed.

**Public demo on Render + Vercel:**

```dotenv
# Render (API)
ENVIRONMENT=production
CORS_ORIGINS=https://your-app.vercel.app
ALLOW_HISTORY_DELETE=false
DATABASE_URL=postgres://...        # optional, keeps history across redeploys

# Vercel (UI)
VITE_API_BASE_URL=https://your-api.onrender.com
```

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full steps.

## Rules

- Never commit `.env`. It is git-ignored; only `.env.example` is tracked.
- `VITE_*` values end up in public JavaScript. Never put a secret in one.
