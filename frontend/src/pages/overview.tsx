import {
  Activity,
  ArrowRight,
  CircleCheck,
  Download,
  Eye,
  Gauge,
  ScanSearch,
  RefreshCw,
  Server,
  ShieldAlert,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { Legend, ChartCard, SERIES } from '@/components/charts/common'
import {
  AmountDistributionChart,
  ClassDonut,
  HourlyFraudChart,
  HourlyVolumeChart,
  ProbabilityHistogram,
  RiskDistributionChart,
} from '@/components/charts/dataset-charts'
import { DatasetSelect } from '@/components/dashboard/dataset-select'
import { KpiCard } from '@/components/dashboard/kpi-card'
import { RiskCaptureSummary } from '@/components/dashboard/risk-capture'
import { TransactionDrawer } from '@/components/dashboard/transaction-drawer'
import {
  ActualClassBadge,
  DemoModelBadge,
  PredictionBadge,
  RiskBadge,
  SyntheticBadge,
} from '@/components/shared/badges'
import { PageHeader } from '@/components/shared/page-header'
import { ChartSkeleton, EmptyState, ErrorState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useActiveDataset, useDashboard, useGenerateReport, useHealth, useTransactions } from '@/hooks/useApi'
import { api, errorMessage } from '@/services/api'
import type { DatasetName, TimeRange, TransactionSummary } from '@/types/api'
import { downloadBlob, filenameFromHeader } from '@/utils/download'
import {
  fmtAmount,
  fmtCompactAmount,
  fmtDateTime,
  fmtDuration,
  fmtElapsed,
  fmtInt,
  fmtNum,
  fmtPct,
  fmtProb,
  fmtRelative,
  TIME_RANGE_LABEL,
} from '@/utils/format'

export default function OverviewPage() {
  const { dataset } = useActiveDataset()
  const [timeRange, setTimeRange] = useState<TimeRange>('all')
  const [selected, setSelected] = useState<string | null>(null)
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useDashboard(dataset, timeRange)
  const health = useHealth()
  const report = useGenerateReport()

  const exportReport = async () => {
    try {
      const rep = await report.mutateAsync({ type: 'dataset_summary', dataset })
      const res = await api.reportFile(rep.id, 'pdf')
      downloadBlob(res.data, filenameFromHeader(res.headers['content-disposition'], 'fraudguard_report.pdf'))
      toast.success('Dataset summary report exported')
    } catch (e) {
      toast.error('Export failed', { description: errorMessage(e) })
    }
  }

  const k = data?.kpis
  const model = data?.model

  return (
    <>
      <PageHeader
        title="Fraud Intelligence Overview"
        description="Transaction volume, fraud prevalence and model risk scores across the selected dataset."
        actions={
          <>
            <DatasetSelect />
            <Select value={timeRange} onValueChange={(v) => setTimeRange(v as TimeRange)}>
              <SelectTrigger aria-label="Time range" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TIME_RANGE_LABEL).map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                void refetch()
                void health.refetch()
              }}
              disabled={!dataset || isFetching}
              aria-label="Refresh dashboard"
              title={
                dataUpdatedAt
                  ? `Updated ${new Date(dataUpdatedAt).toLocaleTimeString()}. Click to refresh.`
                  : 'Refresh'
              }
            >
              <RefreshCw className={cn(isFetching && 'animate-spin motion-reduce:animate-none')} />
            </Button>
            <Button onClick={exportReport} disabled={report.isPending || !dataset}>
              <Download /> {report.isPending ? 'Exporting…' : 'Export report'}
            </Button>
          </>
        }
      />

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : (
        <div className={isFetching && !isLoading ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {isLoading || !k ? (
              Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[168px] rounded-xl" />)
            ) : (
              <>
                <KpiCard
                  index={0}
                  icon={Activity}
                  label="Total Transactions"
                  value={fmtInt(k.total)}
                  context={`Over ${k.time_span_hours.toFixed(1)} hours · volume ${fmtCompactAmount(k.total_amount)}`}
                  spark={data.sparklines.total}
                  color={SERIES.legit}
                />
                <KpiCard
                  index={1}
                  icon={ShieldAlert}
                  label="Fraudulent Transactions"
                  value={fmtInt(k.fraud)}
                  context={`Labelled Class = 1 · ${fmtCompactAmount(k.fraud_amount)} total`}
                  spark={data.sparklines.fraud}
                  color={SERIES.fraud}
                />
                <KpiCard
                  index={2}
                  icon={CircleCheck}
                  label="Legitimate Transactions"
                  value={fmtInt(k.legitimate)}
                  context="Labelled Class = 0"
                  spark={data.sparklines.legitimate}
                  color="var(--success)"
                />
                <KpiCard
                  index={3}
                  icon={Gauge}
                  label="Fraud Rate"
                  value={fmtPct(k.fraud_rate, 3)}
                  context={`≈ 1 in ${k.fraud ? fmtInt(Math.round(k.total / k.fraud)) : '—'} transactions`}
                  spark={data.sparklines.fraud_rate}
                  color="var(--warning)"
                />
              </>
            )}
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <ChartCard
              className="xl:col-span-2"
              title="Transaction activity"
              description="Transactions per hour since the first record in the dataset"
              table={
                data
                  ? {
                      columns: ['Hour', 'Transactions', 'Fraud'],
                      rows: data.activity.map((a) => [a.hour, a.total, a.fraud]),
                    }
                  : undefined
              }
            >
              {isLoading || !data ? (
                <ChartSkeleton height={240} />
              ) : (
                <HourlyVolumeChart data={data.activity} />
              )}
            </ChartCard>
            <ChartCard
              title="Fraud vs legitimate"
              description="Class balance from dataset labels"
              legend={
                <Legend
                  items={[
                    { label: `Legitimate ${data ? fmtInt(k?.legitimate) : ''}`, color: SERIES.legit },
                    { label: `Fraud ${data ? fmtInt(k?.fraud) : ''}`, color: SERIES.fraud },
                  ]}
                />
              }
            >
              {isLoading || !k ? (
                <ChartSkeleton height={220} />
              ) : (
                <ClassDonut fraud={k.fraud} legitimate={k.legitimate} />
              )}
              <p className="text-subtle-foreground text-[11px] leading-relaxed">
                Severe imbalance: accuracy alone is meaningless here. The models are judged on
                precision-recall metrics.
              </p>
            </ChartCard>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Fraud activity over elapsed time"
              description="Labelled fraud cases per hour"
              table={
                data
                  ? {
                      columns: ['Hour', 'Fraud', 'Fraud amount'],
                      rows: data.activity.map((a) => [a.hour, a.fraud, fmtAmount(a.fraud_amount)]),
                    }
                  : undefined
              }
            >
              {isLoading || !data ? (
                <ChartSkeleton height={240} />
              ) : (
                <HourlyFraudChart data={data.activity} />
              )}
            </ChartCard>
            <ChartCard
              title="Transaction amount distribution"
              description="Counts per amount bucket (log scale)"
              legend={
                <Legend
                  items={[
                    { label: 'Legitimate', color: SERIES.legit },
                    { label: 'Fraud', color: SERIES.fraud },
                  ]}
                />
              }
              table={
                data
                  ? {
                      columns: ['Amount', 'Legitimate', 'Fraud', 'Fraud rate'],
                      rows: data.amount_distribution.map((a) => [
                        a.bucket,
                        a.legitimate,
                        a.fraud,
                        fmtPct(a.fraud_rate, 3),
                      ]),
                    }
                  : undefined
              }
            >
              {isLoading || !data ? (
                <ChartSkeleton height={260} />
              ) : (
                <AmountDistributionChart data={data.amount_distribution} />
              )}
            </ChartCard>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title="Risk score distribution"
              description="Model fraud probability for every transaction, split by actual label (log scale)"
              legend={
                data?.probability_histogram ? (
                  <Legend
                    items={[
                      { label: 'Actually legitimate', color: SERIES.legit },
                      { label: 'Actually fraud', color: SERIES.fraud },
                    ]}
                  />
                ) : undefined
              }
            >
              {isLoading ? (
                <ChartSkeleton height={260} />
              ) : data?.probability_histogram ? (
                <ProbabilityHistogram data={data.probability_histogram} threshold={model?.threshold} />
              ) : (
                <EmptyState
                  icon={Gauge}
                  title="No model predictions yet"
                  description="Train a model with `python -m ml.train` (or the demo profile) and restart the API to see risk scores."
                />
              )}
            </ChartCard>
            <ChartCard title="Risk categories" description="Predicted risk band vs. labelled fraud">
              {isLoading ? (
                <ChartSkeleton height={200} />
              ) : data?.risk_distribution ? (
                <>
                  <RiskDistributionChart data={data.risk_distribution} height={140} />
                  <RiskCaptureSummary data={data.risk_distribution} />
                </>
              ) : (
                <EmptyState
                  title="No model loaded"
                  description="Risk categories appear once a model is available."
                />
              )}
            </ChartCard>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <TransactionsCard
              className="xl:col-span-2"
              dataset={dataset}
              timeRange={timeRange}
              recent={data?.recent_transactions}
              loading={isLoading || !data}
              hasModel={!!model}
              onSelect={setSelected}
            />

            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Model performance</CardTitle>
                    <CardDescription>Held-out test split, deployed model</CardDescription>
                  </div>
                  {model?.is_demo && <DemoModelBadge />}
                </CardHeader>
                <CardContent>
                  {!model ? (
                    <EmptyState
                      className="py-6"
                      icon={ScanSearch}
                      title="No trained model"
                      description={health.data?.model_error ?? 'Train a model to enable predictions.'}
                    />
                  ) : (
                    <div className="space-y-3">
                      <div className="text-sm font-medium">{model.display_name}</div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          ['PR-AUC', model.test_metrics.average_precision],
                          ['Precision', model.test_metrics.precision],
                          ['Recall', model.test_metrics.recall],
                        ].map(([l, v]) => (
                          <div key={l as string} className="bg-elevated/50 rounded-lg border p-2.5">
                            <div className="text-subtle-foreground text-[10px]">{l}</div>
                            <div className="tabular text-base font-semibold">{fmtNum(v as number, 3)}</div>
                          </div>
                        ))}
                      </div>
                      <div className="text-muted-foreground flex justify-between text-xs">
                        <span>Threshold {fmtNum(model.threshold, 3)}</span>
                        <span>Latency {fmtDuration(model.latency?.single_median_ms)}</span>
                      </div>
                      <Button variant="outline" size="sm" className="w-full" asChild>
                        <Link to="/models">Full evaluation</Link>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Recent prediction history</CardTitle>
                    <CardDescription>Logged by the API</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  {!data ? (
                    <Skeleton className="h-24" />
                  ) : data.recent_predictions.length === 0 ? (
                    <EmptyState
                      className="py-6"
                      title="No predictions yet"
                      action={
                        <Button size="sm" asChild>
                          <Link to="/detect">Score a transaction</Link>
                        </Button>
                      }
                    />
                  ) : (
                    <ul className="space-y-2.5">
                      {data.recent_predictions.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono">#{p.id}</span>
                              <Badge variant="outline">{p.source}</Badge>
                            </div>
                            <div className="text-subtle-foreground mt-0.5">
                              {fmtAmount(p.amount)} · {fmtRelative(p.created_at)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="tabular">{fmtProb(p.fraud_probability)}</span>
                            <RiskBadge risk={p.risk_category} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Dataset information</CardTitle>
                  <CardDescription>{data?.dataset.label ?? 'Loading…'}</CardDescription>
                </div>
                {data?.dataset.is_synthetic && <SyntheticBadge />}
              </CardHeader>
              <CardContent>
                {data ? (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                    <dt className="text-muted-foreground">Rows</dt>
                    <dd className="tabular text-right">{fmtInt(data.dataset.rows)}</dd>
                    <dt className="text-muted-foreground">Features</dt>
                    <dd className="text-right">Time, V1–V28 (PCA), Amount</dd>
                    <dt className="text-muted-foreground">Exact duplicates</dt>
                    <dd className="tabular text-right">{fmtInt(data.dataset.validation.duplicate_rows)}</dd>
                    <dt className="text-muted-foreground">Missing values</dt>
                    <dd className="tabular text-right">
                      {fmtInt(
                        Object.values(data.dataset.validation.missing_values).reduce((a, b) => a + b, 0),
                      )}
                    </dd>
                    <dt className="text-muted-foreground">SHA-256</dt>
                    <dd className="truncate text-right font-mono" title={data.dataset.sha256}>
                      {data.dataset.sha256.slice(0, 16)}…
                    </dd>
                  </dl>
                ) : (
                  <Skeleton className="h-28" />
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Backend health</CardTitle>
                  <CardDescription>Live status from /api/v1/health</CardDescription>
                </div>
                <Server className="text-muted-foreground size-4" aria-hidden />
              </CardHeader>
              <CardContent>
                {health.data ? (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd className="text-right">
                      <Badge variant={health.data.status === 'ok' ? 'success' : 'warning'}>
                        {health.data.status}
                      </Badge>
                    </dd>
                    <dt className="text-muted-foreground">Database</dt>
                    <dd className="text-right">{health.data.database}</dd>
                    <dt className="text-muted-foreground">API version</dt>
                    <dd className="text-right">{health.data.version}</dd>
                    <dt className="text-muted-foreground">Uptime</dt>
                    <dd className="text-right">{fmtDuration(health.data.uptime_seconds * 1000)}</dd>
                    <dt className="text-muted-foreground">Model trained</dt>
                    <dd className="text-right">{model ? fmtDateTime(model.trained_at) : '—'}</dd>
                  </dl>
                ) : health.error ? (
                  <ErrorState error={health.error} onRetry={() => health.refetch()} className="py-4" />
                ) : (
                  <Skeleton className="h-28" />
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <TransactionDrawer id={selected} onClose={() => setSelected(null)} />
    </>
  )
}

function TxTable({ rows, onSelect }: { rows: TransactionSummary[]; onSelect: (id: string) => void }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5">Transaction</TableHead>
          <TableHead>Elapsed time</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Fraud prob.</TableHead>
          <TableHead>Prediction</TableHead>
          <TableHead>Actual</TableHead>
          <TableHead className="pr-5 text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((t) => (
          <TableRow key={t.id}>
            <TableCell className="pl-5 font-mono text-xs">{t.id}</TableCell>
            <TableCell className="text-muted-foreground text-xs">{fmtElapsed(t.time)}</TableCell>
            <TableCell className="tabular text-right">{fmtAmount(t.amount)}</TableCell>
            <TableCell className="tabular text-right">
              {t.prediction ? fmtProb(t.prediction.fraud_probability) : '—'}
            </TableCell>
            <TableCell>
              {t.prediction ? (
                <PredictionBadge label={t.prediction.predicted_label} />
              ) : (
                <span className="text-subtle-foreground text-xs">No model</span>
              )}
            </TableCell>
            <TableCell>
              <ActualClassBadge value={t.actual_class} />
            </TableCell>
            <TableCell className="pr-5 text-right">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`View ${t.id}`}
                onClick={() => onSelect(t.id)}
              >
                <Eye />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Recent transactions, with a tab for the highest model risk scores in the same range. */
function TransactionsCard({
  className,
  dataset,
  timeRange,
  recent,
  loading,
  hasModel,
  onSelect,
}: {
  className?: string
  dataset: DatasetName | undefined
  timeRange: TimeRange
  recent: TransactionSummary[] | undefined
  loading: boolean
  hasModel: boolean
  onSelect: (id: string) => void
}) {
  const [view, setView] = useState<'recent' | 'risk'>('recent')
  const showRisk = view === 'risk' && hasModel
  const risky = useTransactions({
    dataset: showRisk ? dataset : undefined,
    time_range: timeRange,
    sort_by: 'probability',
    sort_dir: 'desc',
    page: 1,
    page_size: recent?.length || 8,
  })
  const rows = showRisk ? risky.data?.items : recent
  const busy = showRisk ? risky.isLoading : loading

  return (
    <Card className={cn('min-w-0', className)}>
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>{showRisk ? 'Highest-risk transactions' : 'Recent transactions'}</CardTitle>
          <CardDescription>
            {showRisk
              ? 'Highest model fraud probability in the selected range'
              : 'Latest records by elapsed time in the selected range'}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          {hasModel && (
            <Tabs value={view} onValueChange={(v) => setView(v as 'recent' | 'risk')}>
              <TabsList aria-label="Transactions to show">
                <TabsTrigger value="recent">Recent</TabsTrigger>
                <TabsTrigger value="risk">Highest risk</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <Button variant="ghost" size="sm" asChild>
            <Link to={showRisk ? '/transactions?sort=risk' : '/transactions'}>
              View all <ArrowRight />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-2">
        {busy || !rows ? (
          showRisk && risky.error ? (
            <ErrorState error={risky.error} onRetry={() => risky.refetch()} className="py-6" />
          ) : (
            <div className="space-y-2 px-5">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          )
        ) : rows.length === 0 ? (
          <EmptyState title="No transactions in this range" />
        ) : (
          <TxTable rows={rows} onSelect={onSelect} />
        )}
      </CardContent>
    </Card>
  )
}
