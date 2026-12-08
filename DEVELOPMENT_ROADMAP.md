# Development roadmap

The project was **planned** as a six-week build from 10 July to 20 August 2026. The **actual** work happened later
and much faster, in an AI-assisted build that started on 8 December 2026. Both are shown below so the plan and the
real history never get mixed up. Git history only contains real commit dates. Nothing was backdated to fit the plan.

| Week | Planned window | Milestone | Planned deliverables | Actual completion | Status |
|------|----------------|-----------|----------------------|-------------------|--------|
| 1 | 10 Jul – 16 Jul 2026 | Foundations & data | Repo setup, licence, tooling, dataset schema and validation, leakage-safe split, synthetic demo data | 8 Dec 2026 | ✅ Done |
| 2 | 17 Jul – 23 Jul 2026 | Modelling | Feature engineering, LR / DT / RF / XGBoost / Isolation Forest, imbalance strategies, CV tuning, MLflow | 8 Dec 2026 | ✅ Done |
| 3 | 24 Jul – 30 Jul 2026 | Evaluation & explainability | Calibration, threshold optimisation, test evaluation, SHAP, model registry with checksums, drift (PSI), ML tests | 8 Dec 2026 | ✅ Done |
| 4 | 31 Jul – 6 Aug 2026 | Backend API | FastAPI, SQLAlchemy + Alembic, prediction / batch / explain / analytics / reports endpoints, error handling, API tests | 8 Dec 2026 | ✅ Done |
| 5 | 7 Aug – 13 Aug 2026 | Frontend | Design system, 8 pages + 404, charts, tables, forms, dark mode, command palette, accessibility | 8 Dec 2026 | ✅ Done |
| 6 | 14 Aug – 20 Aug 2026 | Ship | Frontend tests, EDA notebook, Docker, CI, deployment configs, documentation | 8 Dec 2026 | ✅ Done (deployment pending) |

## Not done yet

| Item | Why it is open |
|------|----------------|
| Public deployment (Render + Vercel) | Needs the owner's Render and Vercel accounts. Steps are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Screenshots and live demo links in README | Added once real screenshots and URLs exist |
| Playwright e2e in CI | Tests exist (`frontend/e2e`); CI wiring needs a running API in the job |

## Possible next steps

- Run the e2e suite in CI against `docker compose` services
- Cost-sensitive threshold (expected loss per FP/FN) as an alternative to max-F1
- Scheduled drift report comparing recent predictions to the training profile
- Authentication, if the demo ever stores anything beyond anonymised features
