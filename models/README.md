# models/

Trained model versions are written here by `python -m ml.train`:

```
models/
├── registry.json                     # active version + version history
└── <version>/
    ├── model.joblib                  # estimator + preprocessing pipeline (checksum-verified on load)
    ├── metadata.json                 # params, threshold, dataset hash, library versions, SHA-256
    ├── metrics.json                  # full evaluation (consumed by the frontend)
    ├── explainability.json           # global SHAP summary
    └── splits.npz                    # row indices of train / validation / test splits (no data)
```

## What is committed

Only the released real-data model, `xgboost-scale-pos-weight-20261208-072548`, and `registry.json` are tracked
(see the exceptions in `.gitignore`). That lets the API and the Docker image start with a real model even where the
Kaggle CSV is not available, such as Render. Every other version you train stays local.

Retrain with `python -m ml.train` (real data, about 15 minutes on 4 CPUs) or `python -m ml.train --profile demo`
(synthetic demo model, under a minute). Training activates the new version in `registry.json`.

## Safety

Joblib/pickle files can execute code when loaded. The loader only opens files inside `MODELS_DIR` and refuses any
file whose SHA-256 differs from `metadata.json`. Still, only load model files you trained yourself.
The model must be loaded with the library versions pinned in `backend/requirements.txt`.
