import { useId, useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { AmountBucket, BoxStats, HourlyPoint, ProbabilityBin, RiskBucket } from '@/types/api'
import { fmtAmount, fmtCompact, fmtInt, fmtNum, fmtPct, fmtShare } from '@/utils/format'
import { RISK_META } from '@/utils/risk'

import { SERIES, TooltipBox, useChartSettings } from './common'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Recharts tooltip payloads are untyped row objects
type TipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: any }> }

/** Converts 0 -> null so log scales skip empty bins instead of breaking. */
const forLog = (v: number, log: boolean) => (log && v <= 0 ? null : v)

export function HourlyVolumeChart({ data, height = 240 }: { data: HourlyPoint[]; height?: number }) {
  const { animate, grid, axis } = useChartSettings()
  const id = useId().replace(/:/g, '')
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <defs>
            <linearGradient id={`vol-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SERIES.legit} stopOpacity={0.28} />
              <stop offset="100%" stopColor={SERIES.legit} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {grid && <CartesianGrid vertical={false} strokeDasharray="3 3" />}
          <XAxis
            dataKey="hour"
            {...axis}
            tickFormatter={(h) => `${h}h`}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis {...axis} tickFormatter={(v) => fmtCompact(v)} width={48} />
          <Tooltip
            cursor={{ stroke: 'var(--subtle-foreground)', strokeDasharray: '3 3' }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  title={`Hour ${payload[0].payload.hour as number}–${(payload[0].payload.hour as number) + 1} after start`}
                  rows={[
                    {
                      label: 'Transactions',
                      value: fmtInt(payload[0].payload.total as number),
                      color: SERIES.legit,
                    },
                    {
                      label: 'Fraud cases',
                      value: fmtInt(payload[0].payload.fraud as number),
                      color: SERIES.fraud,
                    },
                    { label: 'Volume', value: fmtAmount(payload[0].payload.amount as number) },
                  ]}
                />
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey="total"
            name="Transactions"
            stroke={SERIES.legit}
            strokeWidth={2}
            fill={`url(#vol-${id})`}
            isAnimationActive={animate}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function HourlyFraudChart({ data, height = 240 }: { data: HourlyPoint[]; height?: number }) {
  const { animate, grid, axis } = useChartSettings()
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
          {grid && <CartesianGrid vertical={false} strokeDasharray="3 3" />}
          <XAxis
            dataKey="hour"
            {...axis}
            tickFormatter={(h) => `${h}h`}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis {...axis} allowDecimals={false} width={40} />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  title={`Hour ${payload[0].payload.hour as number}–${(payload[0].payload.hour as number) + 1}`}
                  rows={[
                    {
                      label: 'Fraud cases',
                      value: fmtInt(payload[0].payload.fraud as number),
                      color: SERIES.fraud,
                    },
                    { label: 'Fraud amount', value: fmtAmount(payload[0].payload.fraud_amount as number) },
                    {
                      label: 'Fraud rate',
                      value: fmtPct(
                        (payload[0].payload.total as number)
                          ? (payload[0].payload.fraud as number) / (payload[0].payload.total as number)
                          : 0,
                        3,
                      ),
                    },
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="fraud"
            name="Fraud cases"
            fill={SERIES.fraud}
            radius={[4, 4, 0, 0]}
            isAnimationActive={animate}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ClassDonut({
  fraud,
  legitimate,
  height = 220,
}: {
  fraud: number
  legitimate: number
  height?: number
}) {
  const { animate } = useChartSettings()
  const total = fraud + legitimate
  const data = [
    { name: 'Legitimate', value: legitimate, color: SERIES.legit },
    { name: 'Fraud', value: fraud, color: SERIES.fraud },
  ]
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="68%"
            outerRadius="92%"
            paddingAngle={fraud > 0 ? 2 : 0}
            minAngle={4}
            stroke="var(--card)"
            strokeWidth={2}
            isAnimationActive={animate}
          >
            {data.map((d) => (
              <Cell key={d.name} fill={d.color} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  rows={[
                    {
                      label: payload[0].payload.name as string,
                      value: `${fmtInt(payload[0].payload.value as number)} (${fmtPct((payload[0].payload.value as number) / total, 3)})`,
                      color: payload[0].payload.color as string,
                    },
                  ]}
                />
              ) : null
            }
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular text-2xl font-semibold">{fmtPct(total ? fraud / total : 0, 3)}</span>
        <span className="text-muted-foreground text-[11px]">fraud rate</span>
      </div>
    </div>
  )
}

export function AmountDistributionChart({
  data,
  log = true,
  height = 260,
}: {
  data: AmountBucket[]
  log?: boolean
  height?: number
}) {
  const { animate, grid, axis } = useChartSettings()
  const rows = useMemo(
    () => data.map((d) => ({ ...d, legit_v: forLog(d.legitimate, log), fraud_v: forLog(d.fraud, log) })),
    [data, log],
  )
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
          barGap={2}
          barCategoryGap="18%"
        >
          {grid && <CartesianGrid vertical={false} strokeDasharray="3 3" />}
          <XAxis dataKey="bucket" {...axis} interval={0} angle={-30} textAnchor="end" height={48} />
          <YAxis
            {...axis}
            scale={log ? 'log' : 'linear'}
            domain={log ? [1, 'auto'] : [0, 'auto']}
            allowDataOverflow
            tickFormatter={(v) => fmtCompact(v)}
            width={48}
          />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  title={`Amount ${payload[0].payload.bucket as string}`}
                  rows={[
                    {
                      label: 'Legitimate',
                      value: fmtInt(payload[0].payload.legitimate as number),
                      color: SERIES.legit,
                    },
                    {
                      label: 'Fraud',
                      value: fmtInt(payload[0].payload.fraud as number),
                      color: SERIES.fraud,
                    },
                    { label: 'Fraud rate', value: fmtPct(payload[0].payload.fraud_rate as number, 3) },
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="legit_v"
            name="Legitimate"
            fill={SERIES.legit}
            radius={[4, 4, 0, 0]}
            isAnimationActive={animate}
          />
          <Bar
            dataKey="fraud_v"
            name="Fraud"
            fill={SERIES.fraud}
            radius={[4, 4, 0, 0]}
            isAnimationActive={animate}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ProbabilityHistogram({
  data,
  log = true,
  threshold,
  height = 260,
}: {
  data: ProbabilityBin[]
  log?: boolean
  threshold?: number
  height?: number
}) {
  const { animate, grid, axis } = useChartSettings()
  const rows = data.map((d) => ({
    ...d,
    label: `${Math.round(d.bin_start * 100)}–${Math.round(d.bin_end * 100)}%`,
    legit_v: forLog(d.legitimate, log),
    fraud_v: forLog(d.fraud, log),
    above: threshold != null && d.bin_start >= threshold,
    decision:
      threshold == null
        ? ''
        : d.bin_start >= threshold
          ? 'Flagged as fraud'
          : d.bin_end <= threshold
            ? 'Below threshold'
            : 'Bin contains the threshold',
  }))
  // The x-axis is categorical, so the marker sits on the bin that contains the threshold.
  const thresholdBin =
    threshold == null
      ? undefined
      : (rows.find((r) => threshold >= r.bin_start && threshold < r.bin_end) ?? rows.at(-1))
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
          barGap={1}
          barCategoryGap="12%"
        >
          {grid && <CartesianGrid vertical={false} strokeDasharray="3 3" />}
          <XAxis dataKey="label" {...axis} interval={3} />
          <YAxis
            {...axis}
            scale={log ? 'log' : 'linear'}
            domain={log ? [1, 'auto'] : [0, 'auto']}
            allowDataOverflow
            tickFormatter={(v) => fmtCompact(v)}
            width={48}
          />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  title={`Predicted probability ${payload[0].payload.label as string}`}
                  rows={[
                    {
                      label: 'Actually legitimate',
                      value: fmtInt(payload[0].payload.legitimate as number),
                      color: SERIES.legit,
                    },
                    {
                      label: 'Actually fraud',
                      value: fmtInt(payload[0].payload.fraud as number),
                      color: SERIES.fraud,
                    },
                    ...(threshold == null
                      ? []
                      : [
                          {
                            label: 'Model decision',
                            value: payload[0].payload.decision as string,
                          },
                        ]),
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="legit_v"
            name="Actually legitimate"
            fill={SERIES.legit}
            radius={[3, 3, 0, 0]}
            isAnimationActive={animate}
          />
          <Bar
            dataKey="fraud_v"
            name="Actually fraud"
            fill={SERIES.fraud}
            radius={[3, 3, 0, 0]}
            isAnimationActive={animate}
          />
          {thresholdBin && (
            <ReferenceLine
              x={thresholdBin.label}
              stroke="var(--foreground)"
              strokeDasharray="4 3"
              strokeOpacity={0.7}
              label={{
                value: `Threshold ${fmtNum(threshold, 3)}`,
                position: 'insideTopLeft',
                fill: 'var(--muted-foreground)',
                fontSize: 11,
              }}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function RiskDistributionChart({ data, height = 200 }: { data: RiskBucket[]; height?: number }) {
  const total = data.reduce((s, d) => s + d.count, 0)
  return (
    <div className="flex flex-col justify-center gap-4" style={{ minHeight: height }}>
      {data.map((d) => {
        const meta = RISK_META[d.category]
        const share = total ? d.count / total : 0
        return (
          <div key={d.category}>
            <div className="mb-1.5 flex items-baseline justify-between text-xs">
              <span className="flex items-center gap-2 font-medium">
                <span className="size-2 rounded-full" style={{ background: meta.color }} />
                {meta.label}
              </span>
              <span className="text-muted-foreground tabular">
                {fmtInt(d.count)} · {fmtShare(share, 2)} · {fmtInt(d.actual_fraud)} actual fraud
              </span>
            </div>
            <div className="bg-elevated h-2 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full transition-[width] duration-700"
                style={{ width: `${Math.max(share * 100, d.count ? 0.6 : 0)}%`, background: meta.color }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function HourOfDayChart({
  data,
  height = 240,
}: {
  data: { hour: number; total: number; fraud: number; fraud_rate: number }[]
  height?: number
}) {
  const { animate, grid, axis } = useChartSettings()
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -4 }}>
          {grid && <CartesianGrid vertical={false} strokeDasharray="3 3" />}
          <XAxis
            dataKey="hour"
            {...axis}
            tickFormatter={(h) => `${String(h).padStart(2, '0')}:00`}
            interval={3}
          />
          <YAxis {...axis} tickFormatter={(v) => fmtPct(v, 2)} width={56} />
          <Tooltip
            cursor={{ stroke: 'var(--subtle-foreground)', strokeDasharray: '3 3' }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  title={`≈ ${String(payload[0].payload.hour).padStart(2, '0')}:00–${String(payload[0].payload.hour).padStart(2, '0')}:59`}
                  rows={[
                    {
                      label: 'Fraud rate',
                      value: fmtPct(payload[0].payload.fraud_rate as number, 3),
                      color: SERIES.fraud,
                    },
                    { label: 'Fraud cases', value: fmtInt(payload[0].payload.fraud as number) },
                    { label: 'Transactions', value: fmtInt(payload[0].payload.total as number) },
                  ]}
                />
              ) : null
            }
          />
          <Line
            type="monotone"
            dataKey="fraud_rate"
            stroke={SERIES.fraud}
            strokeWidth={2}
            dot={{ r: 3, strokeWidth: 0, fill: SERIES.fraud }}
            activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
            isAnimationActive={animate}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Horizontal box plots (one row per group) drawn in SVG. */
export function BoxPlot({
  groups,
  log = false,
  format = fmtAmount,
}: {
  groups: { label: string; color: string; stats: BoxStats | null }[]
  log?: boolean
  format?: (n: number) => string
}) {
  const valid = groups.filter((g) => g.stats) as { label: string; color: string; stats: BoxStats }[]
  if (!valid.length) return <p className="text-muted-foreground text-xs">No data</p>
  const tf = (v: number) => (log ? Math.log10(Math.max(v, 0) + 1) : v)
  const lo = Math.min(...valid.map((g) => tf(g.stats.whisker_low)))
  const hi = Math.max(...valid.map((g) => tf(g.stats.whisker_high)))
  const span = hi - lo || 1
  const x = (v: number) => 8 + ((tf(v) - lo) / span) * 84 // percent
  return (
    <div className="space-y-5">
      {valid.map((g) => {
        const s = g.stats
        return (
          <div key={g.label} className="group">
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="size-2 rounded-[3px]" style={{ background: g.color }} />
                {g.label}
              </span>
              <span className="text-muted-foreground tabular">
                median {format(s.median)} · IQR {format(s.q1)}–{format(s.q3)} · n={fmtInt(s.count)}
              </span>
            </div>
            <svg
              viewBox="0 0 100 16"
              preserveAspectRatio="none"
              className="h-8 w-full overflow-visible"
              role="img"
              aria-label={`${g.label}: min ${format(s.whisker_low)}, Q1 ${format(s.q1)}, median ${format(s.median)}, Q3 ${format(s.q3)}, max ${format(s.whisker_high)}`}
            >
              <line
                x1={x(s.whisker_low)}
                x2={x(s.whisker_high)}
                y1={8}
                y2={8}
                stroke="var(--subtle-foreground)"
                strokeWidth={0.4}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={x(s.whisker_low)}
                x2={x(s.whisker_low)}
                y1={4}
                y2={12}
                stroke="var(--subtle-foreground)"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={x(s.whisker_high)}
                x2={x(s.whisker_high)}
                y1={4}
                y2={12}
                stroke="var(--subtle-foreground)"
                vectorEffect="non-scaling-stroke"
              />
              <rect
                x={x(s.q1)}
                y={2}
                width={Math.max(x(s.q3) - x(s.q1), 0.4)}
                height={12}
                rx={1}
                fill={g.color}
                fillOpacity={0.25}
                stroke={g.color}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={x(s.median)}
                x2={x(s.median)}
                y1={2}
                y2={14}
                stroke={g.color}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        )
      })}
      <div className="text-subtle-foreground flex justify-between text-[10px]">
        <span>{format(Math.min(...valid.map((g) => g.stats.whisker_low)))}</span>
        <span>{log ? 'log scale · whiskers = 1.5×IQR' : 'whiskers = 1.5×IQR'}</span>
        <span>{format(Math.max(...valid.map((g) => g.stats.whisker_high)))}</span>
      </div>
    </div>
  )
}

/** Correlation heatmap with a diverging blue–gray–rose scale. */
export function CorrelationHeatmap({ features, matrix }: { features: string[]; matrix: number[][] }) {
  const color = (v: number) => {
    const a = Math.min(Math.abs(v), 1)
    const base = v >= 0 ? '244, 63, 94' : '14, 165, 233'
    return `rgba(${base}, ${0.08 + a * 0.85})`
  }
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <div
        className="grid min-w-[560px] gap-[2px] text-[10px]"
        style={{ gridTemplateColumns: `56px repeat(${features.length}, minmax(28px, 1fr))` }}
        role="table"
        aria-label="Feature correlation matrix"
      >
        <div />
        {features.map((f) => (
          <div
            key={f}
            className="text-subtle-foreground truncate pb-1 text-center font-medium"
            role="columnheader"
          >
            {f}
          </div>
        ))}
        {matrix.map((row, i) => (
          <div key={features[i]} className="contents" role="row">
            <div className="text-subtle-foreground flex items-center pr-2 font-medium" role="rowheader">
              {features[i]}
            </div>
            {row.map((v, j) => (
              <div
                key={j}
                role="cell"
                title={`${features[i]} × ${features[j]}: r = ${v.toFixed(3)}`}
                className="hover:ring-foreground/60 flex aspect-square items-center justify-center rounded-[3px] transition-shadow hover:ring-1"
                style={{ background: color(v) }}
              >
                <span className={Math.abs(v) > 0.55 ? 'text-white' : 'text-foreground/80'}>
                  {v.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="text-subtle-foreground mt-3 flex items-center gap-2 text-[10px]">
        <span>−1</span>
        <div
          className="h-2 w-40 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(14,165,233,.93), rgba(148,163,184,.15), rgba(244,63,94,.93))',
          }}
        />
        <span>+1</span>
        <span className="ml-2">Pearson r. Correlation is not causation.</span>
      </div>
    </div>
  )
}
