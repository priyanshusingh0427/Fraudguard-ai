# API reference

Base path: `/api/v1`. Interactive docs (Swagger UI) at `/docs`, OpenAPI JSON at `/openapi.json`.

All errors share one envelope and never include stack traces:

```json
{ "error": { "code": "validation_error", "message": "Request validation failed", "details": [ ... ] } }
```

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | Service, database, model and dataset status |
| GET | `/dashboard/summary?dataset=&time_range=` | KPIs, charts and widgets for the Overview page |
| GET | `/dataset/info` | Available datasets, validation report, statistics, split sizes |
| GET | `/samples/transaction?dataset=&label=fraud\|legitimate\|any&seed=` | One real row from the chosen dataset, to prefill the prediction form |
| GET | `/samples/template.csv?rows=` | CSV template for batch upload (synthetic rows) |
| GET | `/transactions` | Search, filter, sort and page scored transactions (see query params below) |
| GET | `/transactions/export` | Same filters, CSV download (capped by `MAX_EXPORT_ROWS`) |
| GET | `/transactions/{id}` | One transaction with all 30 features, prediction and split |
| POST | `/predict` | Score one transaction (JSON body: `Time`, `V1`–`V28`, `Amount`) |
| POST | `/predict/batch` | Score an uploaded CSV (multipart `file`; size and row limits apply) |
| POST | `/explain` | SHAP explanation for one transaction |
| GET | `/models` | Registered versions and the loaded model |
| GET | `/models/metrics` | Full evaluation of the loaded version (all candidates, curves, calibration) |
| GET | `/models/explainability` | Global SHAP importance and beeswarm sample |
| GET | `/models/{id}` | One candidate's evaluation, or `deployed` for the calibrated model |
| GET | `/analytics?dataset=&split=&time_range=&amount_min=&amount_max=` | Risk analytics aggregations |
| GET | `/predictions/history?page=&page_size=` | Logged predictions |
| DELETE | `/predictions/history` | Delete logged predictions (disabled when `ALLOW_HISTORY_DELETE=false`) |
| GET | `/predictions/batches` | Recent batch jobs |
| GET | `/events` | Application events shown as notifications |
| POST | `/reports/generate` | Body `{"report_type": "dataset_summary" \| "prediction_analysis" \| "model_evaluation", "dataset": "kaggle" \| "synthetic"}` |
| GET | `/reports`, `/reports/{id}` | List / fetch generated reports |
| GET | `/reports/{id}/pdf`, `/reports/{id}/csv` | Download a report |

### `/transactions` query parameters

`page`, `page_size` (≤100), `dataset` (`kaggle`/`synthetic`), `search` (transaction id), `actual` and `predicted`
(`fraud`/`legitimate`), `risk` (`low`/`medium`/`high`), `split` (`train`/`validation`/`test`/`excluded_duplicate`),
`amount_min`, `amount_max`, `prob_min`, `prob_max`, `sort_by`, `sort_dir` (`asc`/`desc`).

### Example: score one transaction

```bash
# Fetch a real sample row, then score it
curl -s "http://localhost:8000/api/v1/samples/transaction?label=fraud" > sample.json
curl -s -X POST http://localhost:8000/api/v1/predict \
  -H "Content-Type: application/json" \
  -d "$(python -c 'import json;print(json.dumps(json.load(open("sample.json"))["features"]))')"
```

The response contains `fraud_probability` (calibrated), `predicted_label`, `risk_category`, the `threshold` used,
`model_version`, latency, and `is_demo_model`, which is true when the model was trained on synthetic data.

### Input rules

- Exactly the 30 dataset features; unknown fields are rejected (`extra="forbid"`).
- `V1`–`V28` must be within ±100, `Amount` within 0–1,000,000, `Time` ≥ 0. All values must be finite.
- No card numbers, CVVs, names or any personal data are accepted or needed.
