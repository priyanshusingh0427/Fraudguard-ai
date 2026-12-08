import { FilterX } from 'lucide-react'
import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { ChartCard, Legend, SERIES, TooltipBox, useChartSettings } from '@/components/charts/common'
import {
  AmountDistributionChart,
  BoxPlot,
  ClassDonut,
  CorrelationHeatmap,
  HourlyFraudChart,
  HourOfDayChart,
  ProbabilityHistogram,
  RiskDistributionChart,
} from '@/components/charts/dataset-charts'
import { DatasetSelect } from '@/components/dashboard/dataset-select'
import { PageHeader } from '@/components/shared/page-header'
import { ChartSkeleton, EmptyState, ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useActiveDataset, useAnalytics, useModels } from '@/hooks/useApi'
import { useDebounce } from '@/hooks/useDebounce'
import type { TimeRange } from '@/types/api'
import { fmtAmount, fmtInt, fmtNum, fmtPct, TIME_RANGE_LABEL } from '@/utils/format'

function CorrelationBars({ data }: { data: { feature: string; correlation: number }[] }) {
  const { animate, grid, axis } = useChartSettings()
  const rows = [...data].sort((a, b) => a.correlation - b.correlation)
  return (
    <div style={{ height: 300 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={2}>
          {grid && <CartesianGrid vertical={false} strokeDasharray="3 3" />}
          <XAxis
            dataKey="feature"
            {...axis}
            interval={0}
            angle={-60}
            textAnchor="end"
            height={44}
            fontSize={10}
          />
          <YAxis {...axis} tickFormatter={(v) => v.toFixed(1)} width={40} domain={[-1, 1]} />
          <ReferenceLine y={0} stroke="var(--subtle-foreground)" />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={(payload[0].payload as { feature: string }).feature}
                  rows={[
                    {
                      label: 'Correlation with Class',
                      value: fmtNum((payload[0].payload as { correlation: number }).correlation, 3),
                    },
                  ]}
                />
              ) : null
            }
          />
          <Bar dataKey="correlation" isAnimationActive={animate} radius={3}>
            {rows.map((r) => (
              <Cell key={r.feature} fill={r.correlation >= 0 ? SERIES.fraud : SERIES.legit} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function AnalyticsPage() {
  const { dataset } = useActiveDataset()
  const models = useModels()
  const [split, setSplit] = useState('all')
  const [timeRange, setTimeRange] = useState<TimeRange>('all')
  const [minA, setMinA] = useState('')
  const [maxA, setMaxA] = useState('')
  const [logScale, setLogScale] = useState(true)
  const dMin = useDebounce(minA, 400)
  const dMax = useDebounce(maxA, 400)
  const params = {
    dataset,
    split,
    time_range: timeRange,
    amount_min: dMin !== '' && !Number.isNaN(Number(dMin)) ? Number(dMin) : undefined,
    amount_max: dMax !== '' && !Number.isNaN(Number(dMax)) ? Number(dMax) : undefined,
  }
  const { data, isLoading, error, refetch, isFetching } = useAnalytics(params)
  const threshold = models.data?.loaded?.threshold
  const filtersActive = split !== 'all' || timeRange !== 'all' || !!minA || !!maxA

  return (
    <>
      <PageHeader
        title="Risk Analytics"
        description="Interactive analysis of fraud patterns using only the information present in the dataset and the model's scores."
        actions={<DatasetSelect />}
      />

      <Card className="mb-5 flex flex-wrap items-center gap-2 p-3">
        <Select value={split} onValueChange={setSplit}>
          <SelectTrigger size="sm" className="min-w-40" aria-label="Data split">
            <span className="text-subtle-foreground">Split:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All rows</SelectItem>
            <SelectItem value="train">Train</SelectItem>
            <SelectItem value="validation">Validation</SelectItem>
            <SelectItem value="test">Test (held-out)</SelectItem>
          </SelectContent>
        </Select>
        <Select value={timeRange} onValueChange={(v) => setTimeRange(v as TimeRange)}>
          <SelectTrigger size="sm" className="min-w-40" aria-label="Time range">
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
        <div className="flex items-center gap-1.5">
          <Input
            className="h-8 w-24 text-xs"
            inputMode="decimal"
            placeholder="Min amount"
            value={minA}
            onChange={(e) => setMinA(e.target.value)}
            aria-label="Minimum amount"
          />
          <span className="text-subtle-foreground">–</span>
          <Input
            className="h-8 w-24 text-xs"
            inputMode="decimal"
            placeholder="Max amount"
            value={maxA}
            onChange={(e) => setMaxA(e.target.value)}
            aria-label="Maximum amount"
          />
        </div>
        <Tabs value={logScale ? 'log' : 'linear'} onValueChange={(v) => setLogScale(v === 'log')}>
          <TabsList>
            <TabsTrigger value="log">Log scale</TabsTrigger>
            <TabsTrigger value="linear">Linear</TabsTrigger>
          </TabsList>
        </Tabs>
        {filtersActive && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSplit('all')
              setTimeRange('all')
              setMinA('')
              setMaxA('')
            }}
          >
            <FilterX /> Reset
          </Button>
        )}
        <span className="text-muted-foreground ml-auto text-xs">
          {data
            ? `${fmtInt(data.counts.total)} transactions · ${fmtInt(data.counts.fraud)} fraud (${fmtPct(data.counts.fraud_rate, 3)})`
            : ''}
        </span>
      </Card>
      {data && split !== 'all' && !data.split_available && (
        <p className="text-warning mb-4 text-xs">
          Split membership is unknown for this dataset (the loaded model was trained on a different file), so
          the split filter returns no rows.
        </p>
      )}

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : isLoading || !data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Card key={i} className="p-5">
              <ChartSkeleton />
            </Card>
          ))}
        </div>
      ) : data.counts.total === 0 ? (
        <Card>
          <EmptyState icon={FilterX} title="No transactions match these filters" />
        </Card>
      ) : (
        <div
          className={isFetching ? 'space-y-4 opacity-70 transition-opacity' : 'space-y-4 transition-opacity'}
        >
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Fraud distribution"
              description="Share of labelled fraud"
              legend={
                <Legend
                  items={[
                    { label: 'Legitimate', color: SERIES.legit },
                    { label: 'Fraud', color: SERIES.fraud },
                  ]}
                />
              }
            >
              <ClassDonut fraud={data.counts.fraud} legitimate={data.counts.legitimate} />
            </ChartCard>
            <ChartCard
              className="lg:col-span-2"
              title="Transaction amount analysis"
              description={`Counts per amount bucket (${logScale ? 'log' : 'linear'} scale)`}
              legend={
                <Legend
                  items={[
                    { label: 'Legitimate', color: SERIES.legit },
                    { label: 'Fraud', color: SERIES.fraud },
                  ]}
                />
              }
              table={{
                columns: ['Amount', 'Legitimate', 'Fraud', 'Fraud rate'],
                rows: data.amount_distribution.map((a) => [
                  a.bucket,
                  a.legitimate,
                  a.fraud,
                  fmtPct(a.fraud_rate, 3),
                ]),
              }}
            >
              <AmountDistributionChart data={data.amount_distribution} log={logScale} />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Legitimate vs fraudulent amounts"
              description="Box plots (log-scaled axis); fraud amounts are typically small"
              info="Box = interquartile range, line = median, whiskers = 1.5×IQR. Outliers beyond the whiskers are counted, not drawn."
            >
              <BoxPlot
                log
                groups={[
                  { label: 'Legitimate', color: SERIES.legit, stats: data.amount_box.legitimate },
                  { label: 'Fraud', color: SERIES.fraud, stats: data.amount_box.fraud },
                ]}
              />
              <div className="text-muted-foreground grid grid-cols-2 gap-3 pt-2 text-xs">
                {(['legitimate', 'fraud'] as const).map((k) =>
                  data.amount_box[k] ? (
                    <div key={k} className="bg-elevated/40 rounded-lg border p-3">
                      <div className="text-foreground mb-1 font-medium capitalize">{k}</div>
                      mean {fmtAmount(data.amount_box[k]!.mean)} · max {fmtAmount(data.amount_box[k]!.max)} ·{' '}
                      {fmtInt(data.amount_box[k]!.outliers)} outliers
                    </div>
                  ) : null,
                )}
              </div>
            </ChartCard>
            <ChartCard
              title="Time-based fraud trend"
              description="Labelled fraud cases per elapsed hour"
              table={{
                columns: ['Hour', 'Transactions', 'Fraud'],
                rows: data.hourly_activity.map((h) => [h.hour, h.total, h.fraud]),
              }}
            >
              <HourlyFraudChart data={data.hourly_activity} />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Fraud rate by approximate hour of day"
              description="Elapsed time mapped to a 24-hour clock"
              info={data.notes[0]}
              table={{
                columns: ['Hour', 'Transactions', 'Fraud', 'Rate'],
                rows: data.hour_of_day.map((h) => [h.hour, h.total, h.fraud, fmtPct(h.fraud_rate, 3)]),
              }}
            >
              <HourOfDayChart data={data.hour_of_day} />
            </ChartCard>
            <ChartCard
              title="Fraud probability histogram"
              description={`Model scores by actual label${threshold != null ? ` · threshold ${fmtPct(threshold, 1)}` : ''}`}
              legend={
                data.probability_histogram ? (
                  <Legend
                    items={[
                      { label: 'Actually legitimate', color: SERIES.legit },
                      { label: 'Actually fraud', color: SERIES.fraud },
                    ]}
                  />
                ) : undefined
              }
            >
              {data.probability_histogram ? (
                <ProbabilityHistogram
                  data={data.probability_histogram}
                  log={logScale}
                  threshold={threshold}
                />
              ) : (
                <EmptyState
                  title="No model predictions"
                  description="Train a model to see the probability distribution."
                />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Risk category distribution"
              description="Predicted risk band and how many are labelled fraud"
            >
              {data.risk_distribution ? (
                <RiskDistributionChart data={data.risk_distribution} />
              ) : (
                <EmptyState title="No model loaded" />
              )}
            </ChartCard>
            <ChartCard
              className="lg:col-span-2"
              title="Correlation with the fraud label"
              description="Pearson correlation of each feature with Class"
              info={data.notes[1]}
              legend={
                <Legend
                  items={[
                    { label: 'Positive', color: SERIES.fraud },
                    { label: 'Negative', color: SERIES.legit },
                  ]}
                />
              }
            >
              {data.correlations ? (
                <CorrelationBars data={data.correlations.with_target} />
              ) : (
                <EmptyState title="Not enough data" />
              )}
            </ChartCard>
          </div>

          {data.correlations && (
            <ChartCard
              title="Feature correlation heatmap"
              description={`Top ${data.correlations.matrix_features.length - 1} features by |correlation| with Class, computed on ${fmtInt(data.correlations.sample_rows)} rows`}
            >
              <CorrelationHeatmap
                features={data.correlations.matrix_features}
                matrix={data.correlations.matrix}
              />
            </ChartCard>
          )}

          {data.feature_comparison.length > 0 && (
            <ChartCard
              title="Feature distributions: legitimate vs fraud"
              description="Box plots for the six features most correlated with fraud. V-features are anonymised PCA components."
            >
              <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
                {data.feature_comparison.map((f) => (
                  <div key={f.feature}>
                    <div className="mb-2 text-xs font-semibold">{f.feature}</div>
                    <BoxPlot
                      format={(n) => fmtNum(n, 2)}
                      groups={[
                        { label: 'Legitimate', color: SERIES.legit, stats: f.legitimate },
                        { label: 'Fraud', color: SERIES.fraud, stats: f.fraud },
                      ]}
                    />
                  </div>
                ))}
              </div>
            </ChartCard>
          )}
        </div>
      )}
    </>
  )
}
