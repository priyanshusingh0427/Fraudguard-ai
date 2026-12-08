"""FraudGuard AI machine-learning package.

Modules:
    schema         Feature schema and validation helpers.
    config         Typed loading of ``ml/config.yaml``.
    data           Dataset loading, validation, splitting and synthetic data generation.
    preprocessing  Feature engineering and preprocessing pipelines.
    models         Model factory and hyperparameter search spaces.
    evaluate       Metrics, curves and plots.
    explain        SHAP-based explanations.
    predict        Loading trained artifacts and scoring transactions.
    registry       Local model registry / versioning.
    drift          Population Stability Index based drift checks.
    train          End-to-end training CLI (``python -m ml.train``).
"""

__version__ = "1.0.0"
