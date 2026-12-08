import {
  BarChart3,
  Database,
  FileDown,
  FileSpreadsheet,
  FileText,
  Gauge,
  Loader2,
  Printer,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { DatasetSelect } from '@/components/dashboard/dataset-select'
import { DemoModelBadge, SyntheticBadge } from '@/components/shared/badges'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { LogoMark } from '@/components/layout/logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useActiveDataset, useGenerateReport, useReport, useReports } from '@/hooks/useApi'
import { cn } from '@/lib/utils'
import { api, errorMessage } from '@/services/api'
import type { ReportDetail, ReportType } from '@/types/api'
import { downloadBlob, filenameFromHeader, toCsv } from '@/utils/download'
import { fmtDateTime } from '@/utils/format'

const TYPES: { type: ReportType; title: string; description: string; icon: typeof Database }[] = [
  {
    type: 'dataset_summary',
    title: 'Dataset summary',
    description: 'Class balance, amounts, duplicates and the features most correlated with fraud.',
    icon: Database,
  },
  {
    type: 'prediction_analysis',
    title: 'Prediction analysis',
    description: 'Volume, risk categories and the latest predictions logged by the API.',
    icon: BarChart3,
  },
  {
    type: 'model_evaluation',
    title: 'Model evaluation',
    description: 'Deployed model test metrics, confusion matrix and the full model comparison.',
    icon: Gauge,
  },
]

function ReportPreview({ report }: { report: ReportDetail }) {
  const c = report.content
  return (
    <article className="print-area bg-card rounded-xl border">
      <header className="flex items-start justify-between gap-4 border-b p-6">
        <div className="flex items-center gap-3">
          <LogoMark className="size-9" />
          <div>
            <p className="text-subtle-foreground text-[11px] font-medium tracking-wider uppercase">
              FraudGuard AI
            </p>
            <h2 className="text-lg font-semibold">{c.title}</h2>
          </div>
        </div>
        <div className="text-muted-foreground text-right text-[11px] leading-relaxed">
          <div>Generated {fmtDateTime(c.generated_at)}</div>
          <div>Report ID {report.id.slice(0, 8)}</div>
        </div>
      </header>
      <div className="grid gap-3 border-b p-6 text-xs sm:grid-cols-2">
        <div>
          <div className="text-subtle-foreground">Dataset version</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-medium">
            {c.dataset.label} {c.dataset.is_synthetic && <SyntheticBadge />}
          </div>
          <div className="text-subtle-foreground mt-0.5 font-mono text-[10px] break-all">
            sha256 {c.dataset.sha256 ?? 'n/a'}
          </div>
        </div>
        <div>
          <div className="text-subtle-foreground">Model version</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-medium">
            {c.model.name} {c.model.is_demo && <DemoModelBadge />}
          </div>
          <div className="text-subtle-foreground mt-0.5 font-mono text-[10px] break-all">
            {c.model.version ?? 'no model loaded'}
          </div>
        </div>
      </div>
      <div className="space-y-7 p-6">
        {c.sections.map((s) => (
          <section key={s.heading} className="break-inside-avoid">
            <h3 className="text-primary mb-2 text-sm font-semibold">{s.heading}</h3>
            {s.paragraphs?.map((p) => (
              <p key={p} className="text-muted-foreground mb-2 text-xs leading-relaxed break-words">
                {p}
              </p>
            ))}
            {s.table && (
              <div className="scrollbar-thin overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-elevated/60">
                    <tr>
                      {s.table.columns.map((col) => (
                        <th
                          key={col}
                          className="text-muted-foreground px-3 py-2 text-left font-medium whitespace-nowrap"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.table.rows.map((r, i) => (
                      <tr key={i} className="border-t">
                        {r.map((v, j) => (
                          <td key={j} className="tabular px-3 py-1.5 whitespace-nowrap">
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
        <section className="break-inside-avoid">
          <h3 className="text-primary mb-2 text-sm font-semibold">Evaluation methodology</h3>
          <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-xs leading-relaxed">
            {c.methodology.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </section>
        <section className="break-inside-avoid">
          <h3 className="text-primary mb-2 text-sm font-semibold">Limitations</h3>
          <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-xs leading-relaxed">
            {c.limitations.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  )
}

export default function ReportsPage() {
  const { dataset } = useActiveDataset()
  const reports = useReports()
  const generate = useGenerateReport()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pending, setPending] = useState<ReportType | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [exportingHistory, setExportingHistory] = useState(false)
  const activeId = selectedId ?? reports.data?.[0]?.id ?? null
  const report = useReport(activeId)

  const onGenerate = async (type: ReportType) => {
    setPending(type)
    try {
      const rep = await generate.mutateAsync({ type, dataset })
      setSelectedId(rep.id)
      toast.success(`${rep.title} generated`)
    } catch (e) {
      toast.error('Report generation failed', { description: errorMessage(e) })
    } finally {
      setPending(null)
    }
  }

  const download = async (kind: 'pdf' | 'csv') => {
    if (!activeId) return
    setDownloading(kind)
    try {
      const res = await api.reportFile(activeId, kind)
      downloadBlob(
        res.data,
        filenameFromHeader(res.headers['content-disposition'], `fraudguard_report.${kind}`),
      )
    } catch (e) {
      toast.error('Download failed', { description: errorMessage(e) })
    } finally {
      setDownloading(null)
    }
  }

  const exportHistory = async () => {
    setExportingHistory(true)
    try {
      const rows = []
      let page = 1
      let pages = 1
      do {
        const res = await api.history(page, 100)
        rows.push(...res.items)
        pages = res.pages
        page += 1
      } while (page <= pages && rows.length < 10_000)
      if (!rows.length) {
        toast.info('No predictions to export yet')
        return
      }
      downloadBlob(
        toCsv(rows as unknown as Record<string, unknown>[], [
          'id',
          'created_at',
          'source',
          'batch_job_id',
          'time_seconds',
          'amount',
          'fraud_probability',
          'predicted_label',
          'risk_category',
          'threshold',
          'model_version',
          'is_demo_model',
          'processing_ms',
        ]),
        'fraudguard_prediction_history.csv',
      )
      toast.success(`Exported ${rows.length.toLocaleString()} predictions`)
    } catch (e) {
      toast.error('Export failed', { description: errorMessage(e) })
    } finally {
      setExportingHistory(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Reports"
        description="Generate reproducible reports with dataset and model versions, methodology and limitations. Export as PDF or CSV, or print."
        actions={
          <>
            <DatasetSelect />
            <Button variant="outline" onClick={exportHistory} disabled={exportingHistory}>
              {exportingHistory ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Export
              prediction history
            </Button>
          </>
        }
      />

      <div className="no-print grid gap-4 md:grid-cols-3">
        {TYPES.map((t) => (
          <Card key={t.type} className="flex flex-col p-5">
            <div className="bg-primary/10 text-primary mb-3 flex size-9 items-center justify-center rounded-lg">
              <t.icon className="size-4" />
            </div>
            <h3 className="text-sm font-semibold">{t.title}</h3>
            <p className="text-muted-foreground mt-1 flex-1 text-xs leading-relaxed">{t.description}</p>
            <Button
              className="mt-4"
              variant="secondary"
              onClick={() => onGenerate(t.type)}
              disabled={pending !== null}
            >
              {pending === t.type ? <Loader2 className="animate-spin" /> : <FileText />} Generate report
            </Button>
          </Card>
        ))}
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="no-print self-start">
          <CardHeader>
            <div>
              <CardTitle>Generated reports</CardTitle>
              <CardDescription>Stored by the API</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="px-2 pb-2">
            {reports.isLoading ? (
              <div className="space-y-2 px-3">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : reports.error ? (
              <ErrorState error={reports.error} onRetry={() => reports.refetch()} />
            ) : !reports.data?.length ? (
              <EmptyState className="py-8" title="No reports yet" description="Generate one above." />
            ) : (
              <ul className="max-h-[520px] scrollbar-thin space-y-1 overflow-y-auto">
                {reports.data.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(r.id)}
                      className={cn(
                        'hover:bg-elevated/60 w-full rounded-lg px-3 py-2.5 text-left transition-colors',
                        activeId === r.id && 'bg-elevated',
                      )}
                    >
                      <div className="text-xs font-medium">{r.title}</div>
                      <div className="text-subtle-foreground mt-0.5 flex items-center gap-2 text-[11px]">
                        {fmtDateTime(r.created_at)}
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                          {r.dataset}
                        </Badge>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-3">
          {activeId && (
            <div className="no-print flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!report.data}>
                <Printer /> Print
              </Button>
              <Button variant="outline" size="sm" onClick={() => download('csv')} disabled={!!downloading}>
                {downloading === 'csv' ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Download
                CSV
              </Button>
              <Button size="sm" onClick={() => download('pdf')} disabled={!!downloading}>
                {downloading === 'pdf' ? <Loader2 className="animate-spin" /> : <FileDown />} Download PDF
              </Button>
            </div>
          )}
          {!activeId ? (
            <Card>
              <EmptyState
                icon={FileText}
                title="Report preview"
                description="Generate a report to preview it here."
              />
            </Card>
          ) : report.isLoading ? (
            <Skeleton className="h-[600px] rounded-xl" />
          ) : report.error ? (
            <Card>
              <ErrorState error={report.error} onRetry={() => report.refetch()} />
            </Card>
          ) : report.data ? (
            <ReportPreview report={report.data} />
          ) : null}
        </div>
      </div>
    </>
  )
}
