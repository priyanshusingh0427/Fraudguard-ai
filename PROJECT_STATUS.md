# Project status

_Last updated: 8 December 2026_

**Overall:** version 1.0.0 is feature-complete and runs locally and in Docker. Public deployment and screenshots are still open.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | Project setup, tooling, licence | ✅ Done |
| 2 | Data validation, leakage-safe split, synthetic demo data | ✅ Done |
| 3 | Model training, tuning, calibration, threshold, evaluation | ✅ Done |
| 4 | SHAP explainability, model registry, drift | ✅ Done |
| 5 | FastAPI backend, database, migrations | ✅ Done |
| 6 | Frontend foundation: design system, layout, routing | ✅ Done |
| 7 | Frontend pages and charts | ✅ Done |
| 8 | Reports, settings, polish, accessibility, responsive layout | ✅ Done |
| 9 | Tests, EDA notebook, Docker, CI | ✅ Done |
| 10 | Documentation and release | ✅ Done locally · ⏳ push + deploy pending |

## Verified on 8 December 2026

| Check | Result |
|-------|--------|
| `pytest ml/tests backend/tests` | 45 passed |
| `npm test` (Vitest) | 17 passed |
| `npm run test:e2e` (Playwright, against the real API + preview build) | 4 passed |
| `ruff check` / `ruff format --check` | clean |
| `npm run lint` / `typecheck` / `format:check` / `build` | clean (1 known ESLint warning from TanStack Table's React Compiler notice) |
| Real training run | Done: `xgboost-scale-pos-weight-20261208-072548`, test PR-AUC 0.806 |
| EDA notebook | Executed end to end on the real dataset |
| Docker | Both images built; the API container passed its health check and served a prediction with the committed model |
| UI review | All pages screenshotted at 1440 px and 390 px; no console errors, no horizontal overflow |

Docker was tested in a sandbox that needed its own proxy certificate, so the OS package step (`libgomp1`) could not be
exercised there. The image worked without it; the step stays in the Dockerfile for safety. GitHub Actions has not run
yet because the repository has not been pushed.

## Open items

- [ ] Push to GitHub and confirm the first CI run is green
- [ ] Deploy API to Render and UI to Vercel ([guide](docs/DEPLOYMENT.md)), then replace the README placeholders
- [ ] Add real screenshots to the README
- [ ] Run Playwright e2e tests in CI

## Known limitations

- Single-user demo: no authentication.
- SQLite history on Render's free plan resets on redeploy unless `DATABASE_URL` points to PostgreSQL.
- Random (not time-based) split, two days of 2013 data, anonymised features; metrics are likely optimistic for newer data.
