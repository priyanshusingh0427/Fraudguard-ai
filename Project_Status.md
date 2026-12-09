# Project status

_Last updated: 9 December 2026_

**Overall:** version 1.0.0 is feature-complete and runs locally and in Docker. The 14-day improvement roadmap is in
progress: **Day 2 of 14 done**, Day 3 (mobile responsiveness and accessibility) is next. Public deployment and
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

**Current day:** Day 2 complete · **Next milestone:** Day 3, mobile responsiveness and accessibility

### Day 2 · 9 December 2026 · Dashboard UI and visual improvements

Work done in a cloud session on top of `origin/main` at `1b7d253`. GitHub is not connected to that session, so the
commits were handed over as a Git bundle and pushed from the owner's machine. Hashes below are from the bundle; they
change if the commit author is rewritten before pushing (see `git log` on GitHub for the final ones).

| Commit | Message |
|--------|---------|
| `961079c` | fix(config): parse comma-separated CORS_ORIGINS from .env files |
| `961cfee` | feat(ui): compact KPI money totals and readable small risk-band shares |
| `dc78c81` | feat(dashboard): show where labelled fraud lands across risk bands |
| `75ae17b` | feat(charts): mark the decision threshold on the risk score histogram |
| `6a4cfee` | feat(dashboard): add a highest-risk view to the overview transactions table |
| `1ad75ae` | feat(dashboard): add a refresh control with last-updated time |
| _this commit_ | docs(roadmap): log Day 2 and fix status file links |

Completed:

- **Bug fix:** following the README quick start (`cp .env.example .env`) crashed the API on startup, because
  pydantic-settings tried to JSON-decode `CORS_ORIGINS`. Comma-separated and JSON lists both work now (4 new tests)
- KPI cards show compact money totals (25.16M instead of 25,162,590.01)
- Risk categories card: bands with a few rows show `<0.01%` instead of `0.00%`, plus a new panel showing where the
  492 labelled frauds land (452 high risk, 1 uncertain, 39 low risk; 98.9% of high-risk alerts are fraud). It says
  plainly that every row is scored, including training data, so these are optimistic, and points to the held-out
  results
- Risk score histogram now draws the decision threshold (0.591). The `threshold` prop was passed but never rendered
- Overview transactions card: Recent / Highest risk tabs; "View all" opens the explorer sorted by probability
  (`/transactions?sort=risk`)
- Fixed horizontal page overflow on phones (390 px) caused by the overview transactions table
- Refresh button with last-updated time in the overview header; server icon on the backend health card
- Links to the renamed `Project_Status.md` fixed in the roadmap, README and FAQ

Tests run on Linux, Python 3.13.18, Node 22.23.5, with the real dataset and the committed model:

| Check | Result |
|-------|--------|
| `ruff check` / `ruff format --check` | clean |
| `pytest ml/tests backend/tests` | 49 passed (45 + 4 new settings tests) |
| `npm run lint` | 0 errors, 1 known warning (TanStack Table) |
| `npm run typecheck` / `format:check` / `build` | clean |
| `npm test` (Vitest) | 21 passed (17 + 4 new) |
| `npm run test:e2e` (Playwright, real API + preview build) | 4 passed |
| Manual check | Overview screenshotted at 1440 px and 390 px, no console errors, no horizontal overflow |

Push status: committed; waiting for the owner to push the bundle to `origin/main`.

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
