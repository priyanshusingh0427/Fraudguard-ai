# Contributing to FraudGuard AI

Thanks for your interest. This is an educational portfolio project, so clear, well-tested changes are preferred over large ones.

## Local setup

See the [README](README.md#quick-start) for full instructions. Short version:

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-ml.txt -r requirements-dev.txt
python -m ml.train --profile demo                       # or download the real dataset first
cd backend && uvicorn app.main:app --reload             # http://localhost:8000/docs
cd frontend && npm ci && npm run dev                    # http://localhost:5173
```

## Before opening a pull request

```bash
ruff check ml backend && ruff format --check ml backend
pytest ml/tests backend/tests -q
cd frontend && npm run lint && npm run typecheck && npm run format:check && npm test && npm run build
```

CI runs the same commands (`.github/workflows/ci.yml`).

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/):

```
feat(api): add CSV export for transactions
fix(ml): keep finite thresholds when downsampling PR curves
docs: explain threshold selection in README
```

Common scopes: `ml`, `api`, `db`, `ui`, `charts`, `ci`, `docker`, `docs`.

## Ground rules

- **Never commit** `data/raw/`, API tokens, `.env` files or anything that looks like a credential.
- **Never fabricate results.** Metrics in docs and UI must come from an actual training run. Synthetic/demo results must be labelled as such.
- **Do not invent features** (merchant, location, customer data). The dataset has `Time`, `V1`–`V28`, `Amount` and nothing else.
- **Only load model files you trained yourself.** Joblib/pickle can execute code on load; the loader verifies a SHA-256 checksum and stays inside `models/`.
- UI controls must do something real. No placeholder buttons.
- Keep charts to one y-axis and the shared palette in `src/components/charts/common.tsx`.
