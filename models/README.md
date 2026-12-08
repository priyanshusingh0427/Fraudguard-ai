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
    └── splits.npz                    # row indices of train / validation / test splits
```

Model binaries are not committed. Recreate them with `python -m ml.train` (real data) or
`python -m ml.train --profile demo` (synthetic demo model, ~30 s). Only load model files you
trained yourself: joblib/pickle files can execute code when loaded.
