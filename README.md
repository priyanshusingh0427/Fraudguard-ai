<div align="center">

# FraudGuard AI

**Intelligent transaction risk detection: an end-to-end, explainable credit card fraud detection prototype.**

[![CI](https://github.com/priyanshusingh0427/fraudguard-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/priyanshusingh0427/fraudguard-ai/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.13-3776AB?logo=python&logoColor=white)
![React](https://img.shields.io/badge/react-19-61DAFB?logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688?logo=fastapi&logoColor=white)

</div>

> **Educational prototype.** FraudGuard AI is a portfolio project for learning fraud classification. It is not suitable for autonomous financial decisions, and it never asks for card numbers, CVVs or personal data.

**Live demo:** not deployed yet · **Screenshots:** coming with the deployment (see the [roadmap](DEVELOPMENT_ROADMAP.md#14-day-plan))

**Contents:** [Project highlights](#project-highlights) · [What it does](#what-it-does) · [Results](#results-real-data-test-split) · [Architecture](#architecture) · [Quick start](#quick-start) · [Configuration](#configuration) · [Pages](#pages) · [Tests](#tests) · [Documentation](#documentation) · [Responsible use](#data-and-responsible-use)

---

## Project highlights

| Metric | Achievement |
|---|---|
| Source dataset | 284,807 transactions |
| Model candidates | 8 (including anomaly-detection baseline) |
| Test ROC-AUC | 96.3% |
| Test fraud detection precision | 97.2% |
| Test fraud detection recall | 73.7% |
| Automated tests documented | 66 (45 Python, 17 frontend, 4 end-to-end) |
| Explainable AI | SHAP-powered explanations |
| Architecture | End-to-end full-stack ML system |

FraudGuard AI demonstrates the complete machine learning lifecycle, from data preprocessing and model selection to explainable predictions, API integration and interactive analytics.

## What it does

- Trains and compares **seven imbalance-aware models** plus an anomaly-detection baseline on the public [ULB credit card fraud dataset](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) (284,807 transactions, 492 frauds).
- Picks the best model on **validation** data, calibrates its probabilities, tunes the decision threshold, and evaluates **once** on an untouched test split.
- Serves predictions, batch CSV scoring and **SHAP explanations** through a FastAPI service.
- Shows everything in a React dashboard: overview KPIs, fraud detection, transaction explorer, risk analytics, model performance, explainable AI, PDF/CSV reports and settings.
- Runs without the dataset in a clearly labelled **synthetic demo mode**.

## Results (real data, test split)

Version `xgboost-scale-pos-weight-20261208-072548`, test split of 56,746 transactions with 95 frauds.

These numbers come from `artifacts/metrics.json`.

**Selected model:** XGBoost with `scale_pos_weight`, isotonic calibration, threshold 0.591 (max-F1 on validation).

| Avg. precision (PR-AUC) | ROC-AUC | Precision | Recall | F1 | Confusion matrix |
|---|---|---|---|---|---|
| 0.806 | 0.963 | 0.972 | 0.737 | 0.838 | TN 56,649 · FP 2 · FN 25 · TP 70 |

All candidates (uncalibrated, each at its own validation-optimised threshold):

| Model | Validation AP | Test AP | ROC-AUC | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| Logistic Regression · class weights | 0.790 | 0.686 | 0.967 | 0.830 | 0.768 | 0.798 |
| Logistic Regression · SMOTE | 0.802 | 0.697 | 0.962 | 0.818 | 0.758 | 0.787 |
| Decision Tree · class weights | 0.754 | 0.689 | 0.894 | 0.865 | 0.674 | 0.757 |
| Random Forest · class weights | 0.870 | 0.800 | 0.943 | 0.877 | 0.747 | 0.807 |
| Random Forest · SMOTE | 0.875 | 0.813 | 0.968 | 0.959 | 0.747 | 0.840 |
| **XGBoost · scale_pos_weight** (selected) | **0.883** | 0.818 | 0.966 | 0.986 | 0.716 | 0.829 |
| XGBoost · SMOTE | 0.876 | 0.829 | 0.964 | 0.973 | 0.747 | 0.845 |
| Isolation Forest (unsupervised baseline) | 0.220 | 0.124 | 0.938 | 0.242 | 0.253 | 0.247 |

How to interpret these results:

- Accuracy (99.95%) is not a useful number here; predicting "legitimate" for everything would score 99.83%.
- XGBoost + SMOTE scored slightly higher on **test**, but the model was chosen on **validation** as it should be.
- With only 95 test frauds, one fraud is about 1.1 percentage points of recall, so small performance differences should be interpreted cautiously.
- The data covers two days in 2013 with anonymised PCA features and a random split, so real-world performance on newer data would likely be lower.

## Architecture

```mermaid
flowchart LR
    subgraph ML["ml/ · offline training"]
        D[(Kaggle CSV<br/>not committed)] --> V[Validate + dedupe]
        V --> S[Stratified split 60/20/20]
        S --> T[CV tuning<br/>7 candidates + baseline]
        T --> C[Select on validation<br/>calibrate + threshold]
        C --> E[Test once]
        E --> A[(models/version<br/>joblib + SHA-256<br/>metrics + SHAP)]
        T -.-> M[(MLflow)]
    end
    subgraph API["backend/ · FastAPI"]
        A --> L[Checksum-verified load]
        L --> SV[Prediction · analytics<br/>reports · explanations]
        SV --> DB[(SQLite / PostgreSQL)]
    end
    subgraph WEB["frontend/ · React + TypeScript"]
        UI[Dashboard pages]
    end
    UI -- "REST /api/v1" --> SV
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack

| Layer | Tools |
|---|---|
| ML | pandas, scikit-learn, XGBoost, imbalanced-learn, SHAP, joblib, MLflow |
| API | FastAPI, Pydantic, SQLAlchemy, Alembic, SQLite (PostgreSQL optional), fpdf2 |
| Web | React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), Recharts, Framer Motion, TanStack Query & Table, React Router, React Hook Form + Zod, Axios, Lucide |
| Quality | Pytest, Vitest, Testing Library, Playwright, Ruff, ESLint, Prettier |
| Delivery | Docker, docker-compose, GitHub Actions, Render, Vercel |

## Quick start

Requirements: Python 3.12+ (tested on 3.13), Node.js 22+.

**Linux / macOS**

```bash
git clone https://github.com/priyanshusingh0427/fraudguard-ai.git
cd fraudguard-ai
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-ml.txt -r requirements-dev.txt
cp .env.example .env

# The committed real-data model works out of the box. To retrain:
# python -m ml.train
# python -m ml.train --profile demo

cd backend && uvicorn app.main:app --reload
# Second terminal, from repository root:
cd frontend && npm ci && npm run dev
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/priyanshusingh0427/fraudguard-ai.git
cd fraudguard-ai
py -3.13 -m venv .venv; .\.venv\Scripts\Activate.ps1
pip install -r requirements-ml.txt -r requirements-dev.txt
Copy-Item .env.example .env
cd backend; uvicorn app.main:app --reload
# Second terminal, from repository root:
cd frontend; npm ci; npm run dev
```

### Local access

| Service | URL |
|---|---|
| Frontend dashboard | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| Interactive API documentation | http://localhost:8000/docs |
| Docker application | http://localhost:8080 |

**Docker:**

```bash
docker compose up --build
```

Without `data/raw/creditcard.csv` the app still runs, with the real model's stored evaluation and the synthetic dataset for browsing (labelled as synthetic everywhere).

## Configuration

Everything is set through environment variables; the defaults in `.env.example` work for local development.

| Variable | Default | Use it to |
|---|---|---|
| `DATABASE_URL` | SQLite in `backend/` | Point at PostgreSQL so history survives redeploys |
| `CORS_ORIGINS` | local Vite ports | Allow your deployed frontend to call the API |
| `ALLOW_HISTORY_DELETE` | `true` | Stop visitors clearing history on a public demo |
| `LOAD_KAGGLE_DATASET` | `true` | Skip loading the real CSV for a faster start |
| `VITE_API_BASE_URL` | empty (same origin) | Tell a separately hosted UI where the API lives (build time) |

Full list, defaults and precedence: [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Pages

| Page | What you can do |
|---|---|
| Overview | KPIs, fraud rate, risk distribution and recent activity for the real or synthetic dataset |
| Fraud Detection | Score one transaction (30 features, sample loader) or a CSV batch with drift check |
| Transactions | Search, filter, sort and export every scored transaction; open details and explanations |
| Risk Analytics | Amount, time, score and risk-band breakdowns with filters |
| Model Performance | Candidate comparison, confusion matrix, PR/ROC/calibration curves, hyperparameters |
| Explainable AI | Global SHAP importance, beeswarm summary, per-transaction explanations |
| Reports | Generate dataset, prediction and model reports; download PDF or CSV |
| Settings | Theme, table page size, chart preferences, API, model and dataset status, prediction history clearing |

## Tests

The project documents 66 automated tests across machine learning, backend, frontend and end-to-end testing.

| Test category | Documented tests |
|---|---|
| Machine learning | 24 |
| Backend API | 21 |
| Frontend unit/component | 17 |
| Playwright end-to-end | 4 |
| **Total** | **66** |

Run the following commands from the repository root:

```bash
pytest ml/tests backend/tests -q
```

Frontend unit tests:

```bash
cd frontend && npm test
```

End-to-end tests (API must be running):

```bash
cd frontend && npm run build && npm run test:e2e
```

CI (`.github/workflows/ci.yml`) runs linting, type checks, unit tests, a demo training run and Docker builds.

## Project layout

```text
ml/          training pipeline, evaluation, SHAP, registry, drift + tests
backend/     FastAPI app, database models, Alembic migrations + tests
frontend/    React app, unit tests (Vitest) and e2e tests (Playwright)
models/      released model version + registry
artifacts/   evaluation outputs and plots from the last real training run
data/        synthetic sample data (the Kaggle CSV goes in data/raw/, git-ignored)
notebooks/   exploratory_analysis.ipynb (executed on the real data)
docs/        architecture, API, configuration, deployment, interview prep
```

## Documentation

| Document | Description |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | System design and architecture |
| [API reference](docs/API.md) | Backend API documentation |
| [Configuration](docs/CONFIGURATION.md) | Environment variables and settings |
| [Deployment](docs/DEPLOYMENT.md) | Render and Vercel deployment |
| [Interview preparation](docs/INTERVIEW_PREP.md) | Technical project preparation |
| [EDA notebook](notebooks/exploratory_analysis.ipynb) | Exploratory data analysis |
| [Development roadmap](DEVELOPMENT_ROADMAP.md) | Future development plans |
| [Project status](PROJECT_STATUS.md) | Current development status |
| [Changelog](CHANGELOG.md) | Project changes |
| [Contributing](CONTRIBUTING.md) | Contribution guidelines |

## Data and responsible use

- The dataset is **not** in this repository. Download it from Kaggle (see [data/README.md](data/README.md)) and respect its licence.
- V1–V28 are anonymised PCA components. Explanations say which components drove a score; they cannot say why in real-world terms, and the app does not pretend otherwise.
- There is no authentication; the app is a single-user demo and must not be exposed with real customer data.
- Model predictions should be interpreted as experimental risk estimates, not definitive evidence of fraud.

---

<div align="center">

**FraudGuard AI**

Machine Learning · Explainable AI · Full-Stack Engineering

Built for learning, experimentation and responsible AI development.

⭐ Star this repository if you find the project useful.

</div>



