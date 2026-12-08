import { Award, Clock, Cpu, FlaskConical, Gauge, Scale, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'

import { ChartCard, CATEGORICAL, Legend } from '@/components/charts/common'
import {
  CalibrationChart,
  ConfusionMatrixView,
  CurveChart,
  MetricComparisonChart,
} from '@/components/charts/model-charts'
import { DemoModelBadge } from '@/components/shared/badges'
import { InfoTip } from '@/components/shared/info-tip'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMetrics, useModels } from '@/hooks/useApi'
import { cn } from '@/lib/utils'
import { ApiError } from '@/services/api'
import type { MetricsBundle, ModelResult, SplitMetrics } from '@/types/api'
import { fmtDateTime, fmtDuration, fmtInt, fmtNum, fmtPct } from '@/utils/format'
import { METRIC_HELP } from '@/utils/metrics'

type MetricKey = 'precision' | 'recall' | 'f1' | 'roc_auc' | 'average_precision'
const METRIC_TABS: { key: MetricKey; label: string }[] = [
  { key: 'average_precision', label: 'Avg. precision' },
  { key: 'precision', label: 'Precision' },
  { key: 'recall', label: 'Recall' },
  { key: 'f1', label: 'F1-score' },
  { key: 'roc_auc', label: 'ROC-AUC' },
]

interface Selectable {
  id: string
  name: string
  test: SplitMetrics
  validation: SplitMetrics
  curves: ModelResult['curves']
  latency: ModelResult['latency']
  params?: Record<string, unknown>
  training_seconds?: number
  tuning_seconds?: number
  threshold: number
  probabilistic: boolean
  cv?: [number | null, number | null]
  notes?: string
}

function toSelectable(m: MetricsBundle): Selectable[] {
  const dep = m.deployed
  return [
    {
      id: 'deployed',
      name: `Deployed · ${dep.display_name} (calibrated: ${dep.calibration.method})`,
      test: dep.test,
      validation: dep.validation,
      curves: dep.curves,
      latency: dep.latency,
      threshold: dep.threshold_selection.threshold,
      probabilistic: true,
    },
    ...m.models.map((r) => ({
      id: r.id,
      name: r.display_name,
      test: r.test,
      validation: r.validation,
      curves: r.curves,
      latency: r.latency,
      params: r.best_params,
      training_seconds: r.training_seconds,
      tuning_seconds: r.tuning_seconds,
      threshold: r.threshold_selection.threshold,
      probabilistic: r.probabilistic,
      cv: [r.cv_average_precision_mean, r.cv_average_precision_std] as [number | null, number | null],
      notes: r.notes,
    })),
  ]
}

function MetricHead({ label, k }: { label: string; k: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {label}
      {METRIC_HELP[k] && <InfoTip>{METRIC_HELP[k]}</InfoTip>}
    </span>
  )
}

export default function ModelsPage() {
  const { data: m, isLoading, error, refetch } = useMetrics()
  const models = useModels()
  const [selectedId, setSelectedId] = useState('deployed')
  const [metric, setMetric] = useState<MetricKey>('average_precision')

  const options = useMemo(() => (m ? toSelectable(m) : []), [m])
  const selected = options.find((o) => o.id === selectedId) ?? options[0]

  if (isLoading) {
    return (
      <>
        <PageHeader
          title="Model Performance"
          description="Evaluation of every trained candidate on the held-out test split."
        />
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </>
    )
  }
  if (error || !m || !selected) {
    const missing = error instanceof ApiError && error.status === 503
    return (
      <>
        <PageHeader
          title="Model Performance"
          description="Evaluation of every trained candidate on the held-out test split."
        />
        <Card>
          {missing ? (
            <EmptyState
              icon={Gauge}
              title="No evaluation results yet"
              description={
                <>
                  Results appear after training. Run <code className="font-mono">python -m ml.train</code>{' '}
                  with the Kaggle dataset, or{' '}
                  <code className="font-mono">python -m ml.train --profile demo</code> for a synthetic demo
                  model. No metrics are shown until training has actually run.
                </>
              }
            />
          ) : (
            <ErrorState error={error} onRetry={() => refetch()} />
          )}
        </Card>
      </>
    )
  }

  const best = m.models.find((r) => r.is_best)!
  const summary = models.data?.loaded
  const dep = m.deployed
  const fraudRate = m.dataset.splits.test.fraud / m.dataset.splits.test.rows
  const curveIds = Array.from(
    new Set([selected.id, 'deployed', best.id, ...m.models.map((r) => r.id)]),
  ).slice(0, 3)
  const curveSeries = curveIds.map((id) => options.find((o) => o.id === id)!).filter(Boolean)

  return (
    <>
      <PageHeader
        title="Model Performance"
        description={`Seven imbalance-aware candidates plus an anomaly baseline, compared on the untouched test split (${fmtInt(m.dataset.splits.test.rows)} rows, ${fmtInt(m.dataset.splits.test.fraud)} fraud).`}
        actions={
          <Select value={selected.id} onValueChange={setSelectedId}>
            <SelectTrigger className="w-full sm:w-[340px]" aria-label="Select model">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {m.demo && (
        <div className="border-warning/30 bg-warning/[0.06] mb-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs">
          <FlaskConical className="text-warning size-4" /> These metrics come from a demo model trained on
          synthetic data and say nothing about real-world performance.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Award className="text-warning size-4" /> Best model: {best.display_name}
              </CardTitle>
              <CardDescription>
                Selected by {m.selection_metric} ({fmtNum(best.validation.average_precision, 4)}), then
                calibrated ({dep.calibration.method}) and thresholded on validation data. Test metrics below
                are for the deployed, calibrated model.
              </CardDescription>
            </div>
            {m.demo && <DemoModelBadge />}
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ['average_precision', 'Avg. precision'],
                  ['roc_auc', 'ROC-AUC'],
                  ['precision', 'Precision'],
                  ['recall', 'Recall'],
                  ['f1', 'F1-score'],
                  ['accuracy', 'Accuracy'],
                  ['false_positive_rate', 'False positive rate'],
                  ['false_negative_rate', 'False negative rate'],
                ] as const
              ).map(([k, l]) => (
                <div key={k} className="bg-elevated/40 rounded-lg border p-3">
                  <div className="text-subtle-foreground flex items-center gap-1 text-[11px]">
                    {l} <InfoTip>{METRIC_HELP[k]}</InfoTip>
                  </div>
                  <div className="tabular mt-1 text-lg font-semibold">
                    {k.startsWith('false') ? fmtPct(dep.test[k], 3) : fmtNum(dep.test[k], 4)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Deployment details</CardTitle>
              <CardDescription className="font-mono break-all">{m.version}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
              <dt className="text-muted-foreground flex items-center gap-1.5">
                <Scale className="size-3.5" />
                Threshold
              </dt>
              <dd className="tabular text-right">{fmtNum(dep.threshold_selection.threshold, 4)}</dd>
              <dt className="text-muted-foreground flex items-center gap-1.5">
                <Clock className="size-3.5" />
                Trained
              </dt>
              <dd className="text-right">{fmtDateTime(m.generated_at)}</dd>
              <dt className="text-muted-foreground flex items-center gap-1.5">
                <Timer className="size-3.5" />
                Latency (median)
              </dt>
              <dd className="tabular text-right">{fmtDuration(dep.latency.single_median_ms)}</dd>
              <dt className="text-muted-foreground flex items-center gap-1.5">
                <Cpu className="size-3.5" />
                Throughput
              </dt>
              <dd className="tabular text-right">{fmtInt(dep.latency.batch_rows_per_second)} rows/s</dd>
              <dt className="text-muted-foreground">Brier (val.)</dt>
              <dd className="tabular text-right">
                {Object.entries(dep.calibration.validation_brier)
                  .map(([k, v]) => `${k}: ${v.toFixed(5)}`)
                  .join(' · ')}
              </dd>
              <dt className="text-muted-foreground">Train / val / test</dt>
              <dd className="tabular text-right">
                {fmtInt(m.dataset.splits.train.rows)} / {fmtInt(m.dataset.splits.validation.rows)} /{' '}
                {fmtInt(m.dataset.splits.test.rows)}
              </dd>
              <dt className="text-muted-foreground">Duplicates removed</dt>
              <dd className="tabular text-right">{fmtInt(m.dataset.duplicates_dropped)}</dd>
              {summary?.library_versions && (
                <>
                  <dt className="text-muted-foreground">Libraries</dt>
                  <dd className="text-right">
                    sklearn {summary.library_versions['scikit-learn']} · xgboost{' '}
                    {summary.library_versions.xgboost}
                  </dd>
                </>
              )}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4 overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Model comparison</CardTitle>
            <CardDescription>
              Test-split metrics at each model's own validation-optimised threshold. CV = 3-fold stratified
              cross-validation on the training split.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Model</TableHead>
                <TableHead className="text-right">
                  <MetricHead label="CV AP" k="average_precision" />
                </TableHead>
                <TableHead className="text-right">Val AP</TableHead>
                <TableHead className="text-right">
                  <MetricHead label="Test AP" k="average_precision" />
                </TableHead>
                <TableHead className="text-right">
                  <MetricHead label="ROC-AUC" k="roc_auc" />
                </TableHead>
                <TableHead className="text-right">
                  <MetricHead label="Precision" k="precision" />
                </TableHead>
                <TableHead className="text-right">
                  <MetricHead label="Recall" k="recall" />
                </TableHead>
                <TableHead className="text-right">
                  <MetricHead label="F1" k="f1" />
                </TableHead>
                <TableHead className="text-right">
                  <MetricHead label="FPR" k="false_positive_rate" />
                </TableHead>
                <TableHead className="text-right">Train time</TableHead>
                <TableHead className="pr-5 text-right">
                  <MetricHead label="Latency" k="latency" />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {m.models.map((r) => (
                <TableRow
                  key={r.id}
                  className={cn('cursor-pointer', selected.id === r.id && 'bg-primary/[0.05]')}
                  onClick={() => setSelectedId(r.id)}
                >
                  <TableCell className="pl-5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{r.display_name}</span>
                      {r.is_best && (
                        <Badge variant="warning">
                          <Award /> Best
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="tabular text-right">
                    {r.cv_average_precision_mean == null
                      ? '—'
                      : `${fmtNum(r.cv_average_precision_mean, 3)} ± ${fmtNum(r.cv_average_precision_std, 3)}`}
                  </TableCell>
                  <TableCell className="tabular text-right">
                    {fmtNum(r.validation.average_precision, 3)}
                  </TableCell>
                  <TableCell className="tabular text-right font-medium">
                    {fmtNum(r.test.average_precision, 3)}
                  </TableCell>
                  <TableCell className="tabular text-right">{fmtNum(r.test.roc_auc, 3)}</TableCell>
                  <TableCell className="tabular text-right">{fmtNum(r.test.precision, 3)}</TableCell>
                  <TableCell className="tabular text-right">{fmtNum(r.test.recall, 3)}</TableCell>
                  <TableCell className="tabular text-right">{fmtNum(r.test.f1, 3)}</TableCell>
                  <TableCell className="tabular text-right">
                    {fmtPct(r.test.false_positive_rate, 3)}
                  </TableCell>
                  <TableCell className="tabular text-right">
                    {fmtDuration(r.training_seconds * 1000)}
                  </TableCell>
                  <TableCell className="tabular pr-5 text-right">
                    {fmtDuration(r.latency.single_median_ms)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Metric comparison"
          description="Test split · highlighted bar = selected model"
          info={METRIC_HELP[metric]}
          legend={
            <Tabs value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
              <TabsList className="h-auto flex-wrap">
                {METRIC_TABS.map((t) => (
                  <TabsTrigger key={t.key} value={t.key} className="h-6 px-2 text-[11px]">
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
          table={{
            columns: ['Model', METRIC_TABS.find((t) => t.key === metric)!.label],
            rows: options.map((o) => [o.name, fmtNum(o.test[metric], 4)]),
          }}
        >
          <MetricComparisonChart
            highlight={selected.id}
            rows={options.map((o) => ({
              id: o.id,
              name: o.id === 'deployed' ? 'Deployed (calibrated)' : o.name.replace(' · ', ' / '),
              value: o.test[metric],
            }))}
          />
        </ChartCard>
        <ChartCard
          title="Confusion matrix"
          description={`${selected.name} · threshold ${fmtNum(selected.threshold, 4)}`}
          info="Hover or focus a cell for an explanation of the error type."
        >
          <ConfusionMatrixView cm={selected.test.confusion_matrix} />
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Precision-recall curve"
          description="Test split. Dashed line = random classifier (fraud rate)."
          info={METRIC_HELP.average_precision}
          legend={
            <Legend
              items={curveSeries.map((s, i) => ({
                label: `${s.id === 'deployed' ? 'Deployed' : s.name} (AP ${fmtNum(s.test.average_precision, 3)})`,
                color: CATEGORICAL[i],
              }))}
            />
          }
        >
          <CurveChart
            kind="pr"
            baseline={fraudRate}
            series={curveSeries.map((s) => ({ id: s.id, name: s.name, points: s.curves.pr }))}
          />
        </ChartCard>
        <ChartCard
          title="ROC curve"
          description="Test split. Dashed diagonal = random classifier."
          info={METRIC_HELP.roc_auc}
          legend={
            <Legend
              items={curveSeries.map((s, i) => ({
                label: `${s.id === 'deployed' ? 'Deployed' : s.name} (AUC ${fmtNum(s.test.roc_auc, 3)})`,
                color: CATEGORICAL[i],
              }))}
            />
          }
        >
          <CurveChart
            kind="roc"
            series={curveSeries.map((s) => ({ id: s.id, name: s.name, points: s.curves.roc }))}
          />
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <ChartCard
          title="Calibration curve"
          description={`${selected.name} · 10 equal-width bins. Few test rows fall in the middle bins, so those points are noisy.`}
          info="A perfectly calibrated model lies on the diagonal: among transactions scored 0.3, about 30% are fraud."
        >
          {selected.probabilistic && selected.curves.calibration ? (
            <CalibrationChart points={selected.curves.calibration} />
          ) : (
            <EmptyState
              title="Not applicable"
              description="Isolation Forest outputs an anomaly score, not a probability."
            />
          )}
        </ChartCard>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Configuration & hyperparameters</CardTitle>
              <CardDescription>{selected.name}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {selected.params ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
                {Object.entries(selected.params).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground font-mono">{k}</dt>
                    <dd className="tabular truncate text-right font-mono">
                      {typeof v === 'number' ? (Number.isInteger(v) ? v : v.toPrecision(4)) : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : summary ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
                {Object.entries(summary.hyperparameters).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground font-mono">{k}</dt>
                    <dd className="tabular truncate text-right font-mono">
                      {typeof v === 'number' ? (Number.isInteger(v) ? v : v.toPrecision(4)) : String(v)}
                    </dd>
                  </div>
                ))}
                <dt className="text-muted-foreground font-mono">calibration</dt>
                <dd className="text-right font-mono">{summary.calibration}</dd>
              </dl>
            ) : null}
            {selected.notes && <p className="text-subtle-foreground mt-3 text-[11px]">{selected.notes}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Training & inference cost</CardTitle>
              <CardDescription>Wall-clock time on the training machine (4 vCPU)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
              {selected.training_seconds != null && (
                <>
                  <dt className="text-muted-foreground">Final fit</dt>
                  <dd className="tabular text-right">{fmtDuration(selected.training_seconds * 1000)}</dd>
                  <dt className="text-muted-foreground">Tuning (CV search)</dt>
                  <dd className="tabular text-right">{fmtDuration((selected.tuning_seconds ?? 0) * 1000)}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Single prediction (median)</dt>
              <dd className="tabular text-right">{fmtDuration(selected.latency.single_median_ms)}</dd>
              <dt className="text-muted-foreground">Single prediction (p95)</dt>
              <dd className="tabular text-right">{fmtDuration(selected.latency.single_p95_ms)}</dd>
              <dt className="text-muted-foreground">Batch of {fmtInt(selected.latency.batch_rows)}</dt>
              <dd className="tabular text-right">{fmtDuration(selected.latency.batch_ms)}</dd>
              {selected.cv && selected.cv[0] != null && (
                <>
                  <dt className="text-muted-foreground">CV average precision</dt>
                  <dd className="tabular text-right">
                    {fmtNum(selected.cv[0], 4)} ± {fmtNum(selected.cv[1], 4)}
                  </dd>
                </>
              )}
            </dl>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            t: 'Class imbalance',
            d: `Only ${fmtPct(m.dataset.fraud_rate, 3)} of transactions are fraud. A model that never predicts fraud would reach ${fmtPct(1 - m.dataset.fraud_rate, 2)} accuracy, so models are ranked on average precision and fraud-class recall/precision instead.`,
          },
          {
            t: 'False positives vs false negatives',
            d: `False positives (${fmtInt(dep.test.confusion_matrix.fp)} on the test split) inconvenience genuine customers; false negatives (${fmtInt(dep.test.confusion_matrix.fn)}) are missed fraud and direct losses. The threshold trades one against the other.`,
          },
          {
            t: 'Threshold selection',
            d: `The threshold ${fmtNum(dep.threshold_selection.threshold, 4)} maximises ${dep.threshold_selection.objective.toUpperCase()} on the validation split (precision ${fmtNum(dep.threshold_selection.validation_precision, 3)}, recall ${fmtNum(dep.threshold_selection.validation_recall, 3)}). A real issuer would tune it to its own cost of each error type.`,
          },
          {
            t: 'Limitations',
            d: `With ${fmtInt(m.dataset.splits.test.fraud)} fraud cases in the test split, each missed case moves recall by ~${fmtPct(1 / m.dataset.splits.test.fraud, 1)}. The data covers two days in 2013 with anonymised features, so results may not generalise to other periods, regions or products.`,
          },
        ].map((x) => (
          <Card key={x.t} className="p-5">
            <h3 className="text-sm font-semibold">{x.t}</h3>
            <p className="text-muted-foreground mt-2 text-xs leading-relaxed">{x.d}</p>
          </Card>
        ))}
      </div>
    </>
  )
}
