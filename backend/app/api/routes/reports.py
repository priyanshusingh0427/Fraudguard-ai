from __future__ import annotations

from fastapi import APIRouter, Query, status
from fastapi.responses import Response
from sqlalchemy import select

from app.api.deps import DbDep, ModelsDep, StoreDep
from app.core.errors import NotFoundError
from app.database.models import GeneratedReport
from app.schemas.misc import ReportDetail, ReportItem, ReportRequest
from app.services import report_service

router = APIRouter(tags=["reports"])


def _get(db, report_id: str) -> GeneratedReport:
    rep = db.get(GeneratedReport, report_id)
    if rep is None:
        raise NotFoundError(f"Report '{report_id}' not found")
    return rep


@router.post(
    "/reports/generate",
    response_model=ReportDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Generate a dataset, prediction or model evaluation report",
)
def generate(req: ReportRequest, db: DbDep, store: StoreDep, models: ModelsDep) -> ReportDetail:
    rep = report_service.generate(db, store, models, req.report_type, req.dataset)
    return ReportDetail.model_validate(rep)


@router.get("/reports", response_model=list[ReportItem], summary="Previously generated reports")
def list_reports(db: DbDep, limit: int = Query(30, ge=1, le=100)) -> list[ReportItem]:
    return [
        ReportItem.model_validate(r)
        for r in db.scalars(select(GeneratedReport).order_by(GeneratedReport.created_at.desc()).limit(limit))
    ]


@router.get("/reports/{report_id}", response_model=ReportDetail)
def get_report(report_id: str, db: DbDep) -> ReportDetail:
    return ReportDetail.model_validate(_get(db, report_id))


@router.get("/reports/{report_id}/pdf", summary="Download report as PDF")
def report_pdf(report_id: str, db: DbDep) -> Response:
    rep = _get(db, report_id)
    name = f"fraudguard_{rep.report_type}_{rep.created_at:%Y%m%d_%H%M%S}.pdf"
    return Response(
        report_service.to_pdf(rep),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.get("/reports/{report_id}/csv", summary="Download report tables as CSV")
def report_csv(report_id: str, db: DbDep) -> Response:
    rep = _get(db, report_id)
    name = f"fraudguard_{rep.report_type}_{rep.created_at:%Y%m%d_%H%M%S}.csv"
    return Response(
        report_service.to_csv(rep),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
