# Project status

_Last updated: 8 December 2026_

**Overall:** version 1.0.0 is feature-complete and runs locally and in Docker. The 14-day improvement roadmap is in
progress: **Day 1 of 14 done**, Day 2 (dashboard UI and visual improvements) is next. Public deployment and
screenshots are still open.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | Project setup and tooling | ✅ Done |
| 2 | Data validation, leakage-safe split, synthetic demo data | ✅ Done |
| 3 | Model training, tuning, calibration, threshold, evaluation | ✅ Done |
| 4 | SHAP explainability, model registry, drift | ✅ Done |
| 5 | FastAPI backend, database, migrations | ✅ Done |
| 6 | Frontend foundation: design system, layout, routing | ✅ Done |
| 7 | Frontend pages and charts | ✅ Done |
| 8 | Reports, settings, polish, accessibility, responsive layout | ✅ Done |
| 9 | Tests, EDA notebook, Docker, CI | ✅ Done |
| 10 | Documentation and release | ✅ Pushed to GitHub · ⏳ deploy pending |

## Development log

The plan and targets are in [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md#14-day-plan).

**Current day:** Day 1 complete · **Next milestone:** Day 2, dashboard UI and visual improvements

### Day 1 · 8 December 2026 · README, documentation and project configuration

| Commit | Message |
|--------|---------|
| `3942c13` | chore(config): add editor, line-ending and Dependabot config; fix env template |
| `3035661` | docs: add configuration reference and README configuration section |
| _this commit_ | docs(roadmap): add 14-day plan and Day 1 progress log |

Completed:

- `docs/CONFIGURATION.md`: every API and UI environment variable, defaults, precedence and path rules
- README: contents line, configuration section, removed the MIT badge that linked to the deleted LICENSE
- `.env.example`: no longer sets a working-directory-dependent SQLite path; documents `MAX_REQUEST_BODY_MB`
- `.editorconfig` and `.gitattributes` (LF everywhere). On Windows, Prettier's format check failed on 81 files
  because of CRLF checkouts; it now passes
- Dependabot for pip, npm, GitHub Actions and Docker
- Licence metadata removed from `pyproject.toml`

Tests run on Windows 11, Python 3.14.6, Node 26.13.1 before pushing:

| Check | Result |
|-------|--------|
| `ruff check` / `ruff format --check` | clean |
| `pytest ml/tests backend/tests` | 45 passed |
| `npm run lint` | 0 errors, 1 known warning (TanStack Table) |
| `npm run typecheck` / `npm run build` | clean |
| `npm run format:check` | clean (failed on 81 files before the line-ending fix) |
| `npm test` (Vitest) | 17 passed |

Push status: pushed to `origin/main`.

## Verified on 8 December 2026 (v1.0.0 release)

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
exercised there. The image worked without it; the step stays in the Dockerfile for safety.

## Open items

- [x] Push to GitHub
- [ ] Confirm the GitHub Actions run is green (the repository's Actions page is not publicly readable, so this was not checked from here)
- [ ] Deploy API to Render and UI to Vercel ([guide](docs/DEPLOYMENT.md)), then replace the README placeholders
- [ ] Add real screenshots to the README
- [ ] Run Playwright e2e tests in CI

## Known limitations

- On Windows with Python 3.14 the committed model passes its checksum but XGBoost refuses to deserialise it
  ("input stream corrupted"). The file is byte-identical to the released one; it was trained on Python 3.13, which
  is what CI and Docker use. The API degrades gracefully when this happens. Use Python 3.13 locally, or retrain.

- Single-user demo: no authentication.
- SQLite history on Render's free plan resets on redeploy unless `DATABASE_URL` points to PostgreSQL.
- Random (not time-based) split, two days of 2013 data, anonymised features; metrics are likely optimistic for newer data.
