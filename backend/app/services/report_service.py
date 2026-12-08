"""Report generation (JSON content -> preview, PDF and CSV exports).

A report is a list of sections; each section may hold paragraphs, bullet points and a
table. The same structure drives the frontend preview, the PDF and the CSV export.
"""

from __future__ import annotations

import csv
import io
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database.models import GeneratedReport, PredictionRecord
from app.services.analytics_service import analytics
from app.services.data_service import DATASET_LABELS, DatasetStore
from app.services.event_service import record_event
from app.services.model_service import ModelService

TITLES = {
    "dataset_summary": "Dataset Summary Report",
    "prediction_analysis": "Prediction Analysis Report",
    "model_evaluation": "Model Evaluation Report",
}

LIMITATIONS = [
    "FraudGuard AI is an educational prototype. It must not be used to make autonomous financial decisions.",
    "The Kaggle dataset covers two days of European card transactions from September 2013; patterns may not "
    "generalise to other periods, regions or card products.",
    "V1–V28 are anonymised PCA components. They cannot be mapped back to real-world attributes, so explanations "
    "describe model behaviour, not causes of fraud.",
    "With 492 fraud cases (≈0.17%), metrics on the fraud class have wide uncertainty; a few cases can move "
    "precision or recall noticeably.",
    "Labels reflect the dataset providers' ground truth; any labelling errors or selection bias are inherited.",
    "Synthetic demo data is generated for illustration only and does not represent real transactions.",
]


def _pct(x: float | None) -> str:
    return "—" if x is None else f"{x * 100:.2f}%"


def _num(x: float | None, d: int = 4) -> str:
    return "—" if x is None else f"{x:.{d}f}"


def _dataset_report(store: DatasetStore, models: ModelService, dataset: str) -> list[dict[str, Any]]:
    info = store.info(dataset)
    ds = store.get(dataset)
    a = analytics(ds.df)
    box = a["amount_box"]
    sections: list[dict[str, Any]] = [
        {
            "heading": "Dataset overview",
            "paragraphs": [
                f"Source: {DATASET_LABELS[dataset]}"
                + (" — SYNTHETIC DEMO DATA, not real transactions." if info["is_synthetic"] else "."),
                f"File SHA-256: {info['sha256']}",
            ],
            "table": {
                "columns": ["Metric", "Value"],
                "rows": [
                    ["Transactions", f"{info['rows']:,}"],
                    ["Fraudulent (Class = 1)", f"{info['fraud']:,}"],
                    ["Legitimate (Class = 0)", f"{info['legitimate']:,}"],
                    ["Fraud rate", _pct(info["fraud_rate"])],
                    ["Time span", f"{info['time_span_hours']:.1f} hours"],
                    ["Exact duplicate rows", f"{info['validation']['duplicate_rows']:,}"],
                    ["Missing values", str(sum(info["validation"]["missing_values"].values()))],
                ],
            },
        },
        {
            "heading": "Transaction amounts",
            "table": {
                "columns": ["Class", "Median", "Mean", "Q1", "Q3", "Max"],
                "rows": [
                    [name.title(), *(f"{b[k]:,.2f}" for k in ("median", "mean", "q1", "q3", "max"))]
                    for name, b in box.items()
                    if b
                ],
            },
        },
        {
            "heading": "Amount buckets",
            "table": {
                "columns": ["Amount range", "Legitimate", "Fraud", "Fraud rate"],
                "rows": [
                    [r["bucket"], f"{r['legitimate']:,}", f"{r['fraud']:,}", _pct(r["fraud_rate"])]
                    for r in a["amount_distribution"]
                ],
            },
        },
    ]
    if a["correlations"]:
        top = sorted(a["correlations"]["with_target"], key=lambda c: -abs(c["correlation"]))[:10]
        sections.append(
            {
                "heading": "Features most correlated with the fraud label",
                "paragraphs": ["Pearson correlation with Class. Correlation is not causation."],
                "table": {
                    "columns": ["Feature", "Correlation"],
                    "rows": [[c["feature"], _num(c["correlation"])] for c in top],
                },
            }
        )
    return sections


def _prediction_report(db: Session, models: ModelService) -> list[dict[str, Any]]:
    total = db.scalar(select(func.count(PredictionRecord.id))) or 0
    by_label = dict(
        db.execute(
            select(PredictionRecord.predicted_label, func.count()).group_by(PredictionRecord.predicted_label)
        ).all()
    )
    by_risk = dict(
        db.execute(select(PredictionRecord.risk_category, func.count()).group_by(PredictionRecord.risk_category)).all()
    )
    by_source = dict(db.execute(select(PredictionRecord.source, func.count()).group_by(PredictionRecord.source)).all())
    avg_prob = db.scalar(select(func.avg(PredictionRecord.fraud_probability)))
    avg_ms = db.scalar(select(func.avg(PredictionRecord.processing_ms)))
    recent = list(db.scalars(select(PredictionRecord).order_by(PredictionRecord.id.desc()).limit(25)))
    if total == 0:
        return [
            {
                "heading": "Prediction history",
                "paragraphs": ["No predictions have been recorded yet. Run single or batch predictions first."],
            }
        ]
    return [
        {
            "heading": "Prediction volume",
            "table": {
                "columns": ["Metric", "Value"],
                "rows": [
                    ["Total predictions logged", f"{total:,}"],
                    ["Single predictions", f"{by_source.get('single', 0):,}"],
                    ["Batch predictions", f"{by_source.get('batch', 0):,}"],
                    ["Predicted fraud", f"{by_label.get('fraud', 0):,}"],
                    ["Predicted legitimate", f"{by_label.get('legitimate', 0):,}"],
                    ["Mean fraud probability", _pct(avg_prob)],
                    ["Mean model processing time", f"{(avg_ms or 0):.2f} ms"],
                ],
            },
        },
        {
            "heading": "Risk categories",
            "table": {
                "columns": ["Risk category", "Predictions"],
                "rows": [[c.title(), f"{by_risk.get(c, 0):,}"] for c in ("low", "medium", "high")],
            },
        },
        {
            "heading": "Most recent predictions",
            "table": {
                "columns": ["ID", "Created (UTC)", "Source", "Amount", "Probability", "Prediction", "Model"],
                "rows": [
                    [
                        str(r.id),
                        r.created_at.strftime("%Y-%m-%d %H:%M"),
                        r.source,
                        f"{r.amount:,.2f}",
                        _pct(r.fraud_probability),
                        r.predicted_label,
                        r.model_version,
                    ]
                    for r in recent
                ],
            },
        },
    ]


def _model_report(models: ModelService) -> list[dict[str, Any]]:
    if not models.metrics or not models.predictor:
        return [
            {
                "heading": "Model evaluation",
                "paragraphs": ["No trained model is available, so no evaluation results can be reported."],
            }
        ]
    m, meta = models.metrics, models.predictor.metadata
    dep = m["deployed"]
    t = dep["test"]
    cm = t["confusion_matrix"]
    return [
        {
            "heading": "Deployed model",
            "paragraphs": [
                f"{meta['display_name']} (version {meta['version']}), calibration: {meta['calibration']['method']}."
                + (
                    " DEMO MODEL trained on synthetic data — metrics are illustrative only." if meta.get("demo") else ""
                ),
                f"Decision threshold {meta['threshold']:.4f}, chosen on the validation split to maximise "
                f"{dep['threshold_selection']['objective'].upper()}.",
            ],
            "table": {
                "columns": ["Test metric", "Value"],
                "rows": [
                    ["Average precision (PR-AUC)", _num(t["average_precision"])],
                    ["ROC-AUC", _num(t["roc_auc"])],
                    ["Precision (fraud)", _num(t["precision"])],
                    ["Recall (fraud)", _num(t["recall"])],
                    ["F1-score", _num(t["f1"])],
                    ["Accuracy", _num(t["accuracy"])],
                    ["False positive rate", _pct(t["false_positive_rate"])],
                    ["False negative rate", _pct(t["false_negative_rate"])],
                    [
                        "Confusion matrix (TN / FP / FN / TP)",
                        f"{cm['tn']:,} / {cm['fp']:,} / {cm['fn']:,} / {cm['tp']:,}",
                    ],
                ],
            },
        },
        {
            "heading": "Model comparison (test split)",
            "paragraphs": [
                "Model selection used validation average precision; the test split was used once for "
                "the final numbers below. Each model uses its own validation-optimised threshold."
            ],
            "table": {
                "columns": ["Model", "CV AP", "Val AP", "Test AP", "ROC-AUC", "Precision", "Recall", "F1"],
                "rows": [
                    [
                        r["display_name"],
                        _num(r["cv_average_precision_mean"], 3),
                        _num(r["validation"]["average_precision"], 3),
                        _num(r["test"]["average_precision"], 3),
                        _num(r["test"]["roc_auc"], 3),
                        _num(r["test"]["precision"], 3),
                        _num(r["test"]["recall"], 3),
                        _num(r["test"]["f1"], 3),
                    ]
                    for r in m["models"]
                ],
            },
        },
    ]


METHODOLOGY = [
    "Exact duplicate rows are removed before splitting to prevent leakage between splits.",
    "Stratified 60/20/20 train / validation / test split with a fixed random seed.",
    "Scaling and SMOTE are fitted inside cross-validation pipelines on training folds only.",
    "Hyperparameters tuned with stratified K-fold randomised search optimising average precision.",
    "Best model chosen on validation average precision, then probability-calibrated and thresholded on validation.",
    "The test split is used once, for final reporting only.",
]


def generate(
    db: Session, store: DatasetStore, models: ModelService, report_type: str, dataset: str | None
) -> GeneratedReport:
    ds_name = dataset or store.default
    if report_type == "dataset_summary":
        sections = _dataset_report(store, models, ds_name)
    elif report_type == "prediction_analysis":
        sections = _prediction_report(db, models)
    else:
        sections = _model_report(models)
    now = datetime.now(UTC)
    ds_info = store.info(ds_name) if ds_name in store.available else None
    content = {
        "title": TITLES[report_type],
        "generated_at": now.isoformat(),
        "dataset": {
            "name": ds_name,
            "label": DATASET_LABELS.get(ds_name, ds_name),
            "sha256": ds_info["sha256"] if ds_info else None,
            "is_synthetic": ds_info["is_synthetic"] if ds_info else None,
        },
        "model": {
            "version": models.version,
            "name": models.display_name,
            "is_demo": models.predictor.is_demo if models.predictor else None,
        },
        "sections": sections,
        "methodology": METHODOLOGY,
        "limitations": LIMITATIONS,
    }
    rep = GeneratedReport(
        id=str(uuid.uuid4()),
        created_at=now,
        report_type=report_type,
        title=TITLES[report_type],
        dataset=ds_name,
        model_version=models.version,
        content=content,
    )
    db.add(rep)
    db.commit()
    record_event(db, "info", "report", f"{TITLES[report_type]} generated", f"Report {rep.id[:8]} is ready.")
    return rep


def to_csv(rep: GeneratedReport) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    c = rep.content
    w.writerow([c["title"]])
    w.writerow(["Generated at", c["generated_at"]])
    w.writerow(["Dataset", c["dataset"]["label"], c["dataset"].get("sha256") or ""])
    w.writerow(["Model version", c["model"].get("version") or "none"])
    for s in c["sections"]:
        w.writerow([])
        w.writerow([s["heading"]])
        if s.get("table"):
            w.writerow(s["table"]["columns"])
            w.writerows(s["table"]["rows"])
    return buf.getvalue()


def _latin1(text: str) -> str:
    repl = {"—": "-", "–": "-", "≈": "~", "’": "'", "“": '"', "”": '"', "·": "-", "≥": ">=", "≤": "<="}
    for k, v in repl.items():
        text = text.replace(k, v)
    return text.encode("latin-1", "replace").decode("latin-1")


def to_pdf(rep: GeneratedReport) -> bytes:
    from fpdf import FPDF
    from fpdf.fonts import FontFace

    c = rep.content
    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_fill_color(11, 17, 32)
    pdf.rect(0, 0, 210, 28, style="F")
    pdf.set_text_color(248, 250, 252)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(12, 8)
    pdf.cell(0, 8, _latin1(f"FraudGuard AI - {c['title']}"))
    pdf.set_font("Helvetica", "", 9)
    pdf.set_xy(12, 17)
    pdf.cell(0, 6, "Intelligent Transaction Risk Detection - educational prototype")
    pdf.set_text_color(30, 41, 59)
    pdf.set_xy(12, 34)
    pdf.set_font("Helvetica", "", 9)
    meta = [
        f"Generated: {c['generated_at']}",
        f"Dataset: {c['dataset']['label']}" + (" (synthetic)" if c["dataset"].get("is_synthetic") else ""),
        f"Dataset SHA-256: {c['dataset'].get('sha256') or 'n/a'}",
        f"Model version: {c['model'].get('version') or 'no model loaded'}",
    ]
    for line in meta:
        pdf.set_x(12)
        pdf.multi_cell(186, 5, _latin1(line))
    pdf.ln(2)

    def heading(text: str) -> None:
        pdf.ln(3)
        pdf.set_x(12)
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(14, 116, 144)
        pdf.cell(0, 7, _latin1(text), new_x="LMARGIN", new_y="NEXT")
        pdf.set_text_color(30, 41, 59)
        pdf.set_font("Helvetica", "", 9)

    for s in c["sections"]:
        heading(s["heading"])
        for p in s.get("paragraphs", []):
            pdf.set_x(12)
            pdf.multi_cell(186, 5, _latin1(p))
        if s.get("table"):
            pdf.ln(1)
            pdf.set_x(12)
            ncols = len(s["table"]["columns"])
            pdf.set_font("Helvetica", "", 8 if ncols > 5 else 9)
            with pdf.table(
                width=186,
                headings_style=FontFace(emphasis="BOLD", fill_color=(226, 232, 240)),
                line_height=5,
                text_align="LEFT",
            ) as table:
                row = table.row()
                for col in s["table"]["columns"]:
                    row.cell(_latin1(str(col)))
                for r in s["table"]["rows"]:
                    row = table.row()
                    for v in r:
                        row.cell(_latin1(str(v)))
            pdf.set_font("Helvetica", "", 9)
    heading("Evaluation methodology")
    for m in c["methodology"]:
        pdf.set_x(12)
        pdf.multi_cell(186, 5, _latin1(f"- {m}"))
    heading("Limitations")
    for m in c["limitations"]:
        pdf.set_x(12)
        pdf.multi_cell(186, 5, _latin1(f"- {m}"))
    return bytes(pdf.output())
