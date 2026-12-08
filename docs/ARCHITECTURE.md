# Architecture

```mermaid
flowchart LR
    subgraph Offline["Offline training (ml/)"]
        RAW[(creditcard.csv<br/>not committed)] --> VAL[Validate schema<br/>drop duplicates]
        VAL --> SPLIT[Stratified split<br/>60 / 20 / 20]
        SPLIT --> TUNE[CV tuning per candidate<br/>SMOTE inside folds]
        TUNE --> SEL[Select by validation AP]
        SEL --> CAL[Calibrate + pick threshold<br/>on validation]
        CAL --> TEST[Evaluate once on test]
        TEST --> ART[(models/&lt;version&gt;/<br/>model.joblib + metadata<br/>metrics + SHAP)]
        TUNE -.-> MLF[(MLflow tracking)]
    end

    subgraph API["FastAPI (backend/)"]
        ART --> LOAD[Checksum-verified load]
        LOAD --> SVC[Model / data / analytics<br/>prediction / report services]
        SVC --> DB[(SQLite or PostgreSQL<br/>history, jobs, reports, events)]
    end

    subgraph UI["React SPA (frontend/)"]
        PAGES[Overview · Detection · Transactions<br/>Analytics · Models · XAI · Reports · Settings]
    end

    PAGES -- "REST /api/v1 (Axios + TanStack Query)" --> SVC
```

## Training pipeline (`ml/`)

| Step | Module | Notes |
|------|--------|-------|
| Schema & validation | `schema.py`, `data.py` | 31 expected columns, numeric/finite checks, `Class` ∈ {0,1} |
| De-duplication | `data.split_dataset` | Exact duplicates removed **before** splitting (1,081 in the real file) |
| Split | `data.split_dataset` | Stratified train/validation/test 60/20/20, seed 42; row indices saved to `splits.npz` |
| Features | `preprocessing.py` | `log1p(Amount)`, elapsed hours, cyclic hour (sin/cos), scaling. Fitted inside each pipeline, so only on training folds |
| Imbalance | `models.py` | Class weights, SMOTE (imblearn pipeline, so oversampling never touches validation folds) or XGBoost `scale_pos_weight` |
| Tuning | `train.py` | `RandomizedSearchCV`, 3-fold `StratifiedKFold`, scoring = average precision |
| Selection | `train.py` | Best candidate by **validation** AP |
| Calibration | `train.py` | Sigmoid vs isotonic chosen by validation Brier score |
| Threshold | `evaluate.optimise_threshold` | Max-F1 threshold on validation. The test split is not used for any choice |
| Evaluation | `evaluate.py` | Test metrics, PR/ROC curves, calibration curve, confusion matrix, latency |
| Explainability | `explain.py` | SHAP on the uncalibrated base model; engineered features mapped back to the 30 raw features |
| Packaging | `train.py`, `registry.py` | `models/<version>/` with SHA-256 in `metadata.json`; `registry.json` tracks the active version |
| Drift | `drift.py` | PSI against the training reference profile, used for batch uploads (≥100 rows) |

Risk categories use the selected threshold *t*: **high** if p ≥ t, **uncertain (medium)** if 0.5·t ≤ p < t, **low** otherwise.

## API (`backend/`)

Startup (FastAPI lifespan):

1. Run Alembic migrations to head.
2. Load the active model from the registry and verify its checksum (path-traversal guarded).
3. Load datasets: the Kaggle CSV if present, plus the synthetic sample.
4. Score every row once with the loaded model and attach the split each row belonged to (only when the dataset
   hash matches the one recorded at training time, so rows are never mislabelled as "test").

Cross-cutting concerns: structured JSON logging, a request-body size limit, `X-Content-Type-Options: nosniff`,
CORS allow-list, and one error envelope for every failure.

Database tables: `prediction_history`, `batch_jobs`, `model_metadata`, `reports`, `app_events`.

## Frontend (`frontend/`)

- React Router with lazy-loaded pages and a route-level error boundary
- TanStack Query for caching/retries; one Axios client in `src/services/api.ts`
- shadcn/ui-style components on Radix primitives, Tailwind v4 tokens, light/dark themes
- Recharts with a validated colour-blind-safe palette, one y-axis per chart and a table view on every chart
- Forms with React Hook Form + Zod mirroring the API's validation rules

## Security notes

- The Kaggle data and `.env` are git-ignored; nothing secret is baked into images.
- Joblib files can execute code when loaded, so the loader only reads files inside `MODELS_DIR` whose SHA-256 matches
  the metadata written at training time.
- Uploaded CSVs are size- and row-limited, parsed with strict column/type checks, and never written to disk.
- CSV exports escape values beginning with `= + - @` to prevent spreadsheet formula injection.
- There is no authentication: this is a single-user educational demo, and the UI says so instead of faking a login.
