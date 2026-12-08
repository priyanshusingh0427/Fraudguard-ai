# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-08

First complete release.

### Added

- **ML pipeline**: dataset validation, duplicate removal before a stratified 60/20/20 split, feature engineering,
  seven imbalance-aware candidates (Logistic Regression, Decision Tree, Random Forest, XGBoost with class weights,
  SMOTE or `scale_pos_weight`) plus an Isolation Forest baseline, CV tuning on average precision, probability
  calibration, validation-based threshold selection, a single final test evaluation, SHAP explanations, MLflow
  tracking, checksum-verified model registry and PSI drift checks.
- **Synthetic demo mode**: a labelled synthetic dataset and `--profile demo` training so the app runs without the real data.
- **API**: FastAPI service with health, dashboard, dataset, transactions (search, filter, export), single and batch
  prediction, explanations, model metrics, analytics, prediction history, events and PDF/CSV reports; SQLite by
  default, PostgreSQL optional, Alembic migrations.
- **Web UI**: Overview, Fraud Detection (single + CSV batch), Transactions, Risk Analytics, Model Performance,
  Explainable AI, Reports, Settings and a 404 page; dark/light themes, command palette, chart table views,
  responsive layout and keyboard access.
- **Quality**: 24 ML tests, 21 API tests, 17 frontend unit tests, Playwright smoke tests, Ruff, ESLint, Prettier.
- **Delivery**: Dockerfiles, docker-compose (optional PostgreSQL), Render blueprint, Vercel config, GitHub Actions CI.
- **Docs**: README, architecture, API reference, deployment guide, interview preparation notes, EDA notebook.

### Fixed

- PR and ROC curves are downsampled without losing their shape (runs of equal x collapsed, finite thresholds kept).
- Calibration curve uses uniform bins so it shows more than two points on highly imbalanced data.
