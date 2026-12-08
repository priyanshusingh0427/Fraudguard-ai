import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import type { CalibrationPoint, ConfusionMatrix, CurvePoint } from '@/types/api'
import { fmtInt, fmtNum, fmtPct } from '@/utils/format'

import { CATEGORICAL, TooltipBox, useChartSettings } from './common'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Recharts tooltip payloads are untyped row objects
type TipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: any }> }

/** Horizontal bar comparison of one metric across models; the highlighted model gets the accent color. */
export function MetricComparisonChart({
  rows,
  highlight,
  format = (v: number) => fmtNum(v, 3),
  domain = [0, 1],
}: {
  rows: { id: string; name: string; value: number | null }[]
  highlight?: string
  format?: (v: number) => string
  domain?: [number, number | 'auto']
}) {
  const { animate, grid, axis } = useChartSettings()
  const data = rows.filter((r) => r.value != null)
  const height = Math.max(160, data.length * 30 + 30)
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 48, bottom: 0, left: 0 }}
          barCategoryGap={6}
        >
          {grid && <CartesianGrid horizontal={false} strokeDasharray="3 3" />}
          <XAxis type="number" domain={domain} {...axis} tickFormatter={format} />
          <YAxis
            type="category"
            dataKey="name"
            {...axis}
            width={200}
            interval={0}
            tick={{ fontSize: 10.5 }}
          />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  rows={[
                    {
                      label: payload[0].payload.name as string,
                      value: format(payload[0].payload.value as number),
                    },
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="value"
            radius={[0, 4, 4, 0]}
            isAnimationActive={animate}
            label={{
              position: 'right',
              fontSize: 11,
              fill: 'var(--muted-foreground)',
              formatter: (v: unknown) => format(Number(v)),
            }}
          >
            {data.map((r) => (
              <Cell
                key={r.id}
                fill={r.id === highlight ? 'var(--series-legit)' : 'var(--subtle-foreground)'}
                fillOpacity={r.id === highlight ? 1 : 0.45}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export interface CurveSeries {
  id: string
  name: string
  points: CurvePoint[]
}

/** ROC or precision-recall curves for up to four models (fixed categorical order). */
export function CurveChart({
  series,
  kind,
  baseline,
  height = 300,
}: {
  series: CurveSeries[]
  kind: 'roc' | 'pr'
  baseline?: number
  height?: number
}) {
  const { animate, grid, axis } = useChartSettings()
  const shown = series.slice(0, 4)
  const xLabel = kind === 'roc' ? 'False positive rate' : 'Recall'
  const yLabel = kind === 'roc' ? 'True positive rate' : 'Precision'
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart margin={{ top: 8, right: 16, bottom: 18, left: 0 }}>
          {grid && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis
            type="number"
            dataKey="x"
            domain={[0, 1]}
            {...axis}
            tickFormatter={(v) => v.toFixed(1)}
            label={{
              value: xLabel,
              position: 'insideBottom',
              offset: -10,
              fontSize: 11,
              fill: 'var(--subtle-foreground)',
            }}
          />
          <YAxis
            type="number"
            domain={[0, 1]}
            {...axis}
            tickFormatter={(v) => v.toFixed(1)}
            width={44}
            label={{
              value: yLabel,
              angle: -90,
              position: 'insideLeft',
              offset: 12,
              fontSize: 11,
              fill: 'var(--subtle-foreground)',
            }}
          />
          {kind === 'roc' && (
            <ReferenceLine
              segment={[
                { x: 0, y: 0 },
                { x: 1, y: 1 },
              ]}
              stroke="var(--subtle-foreground)"
              strokeDasharray="4 4"
            />
          )}
          {kind === 'pr' && baseline != null && (
            <ReferenceLine y={baseline} stroke="var(--subtle-foreground)" strokeDasharray="4 4" />
          )}
          <Tooltip
            cursor={{ stroke: 'var(--subtle-foreground)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0].payload as CurvePoint & { series?: string }
              return (
                <TooltipBox
                  title={p.series}
                  rows={[
                    { label: xLabel, value: fmtNum(p.x, 3) },
                    { label: yLabel, value: fmtNum(p.y, 3) },
                    ...(p.threshold != null && Number.isFinite(p.threshold)
                      ? [{ label: 'Threshold', value: fmtNum(p.threshold, 4) }]
                      : []),
                  ]}
                />
              )
            }}
          />
          {shown.map((s, i) => (
            <Line
              key={s.id}
              data={s.points.map((p) => ({ ...p, series: s.name }))}
              dataKey="y"
              name={s.name}
              type="linear"
              stroke={CATEGORICAL[i]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
              isAnimationActive={animate}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CalibrationChart({ points, height = 280 }: { points: CalibrationPoint[]; height?: number }) {
  const { animate, grid, axis } = useChartSettings()
  const max = Math.max(0.05, ...points.map((p) => Math.max(p.mean_predicted, p.fraction_positive)))
  const domainMax = Math.min(1, Math.ceil(max * 10) / 10)
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 16, bottom: 18, left: 0 }}>
          {grid && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis
            type="number"
            dataKey="mean_predicted"
            domain={[0, domainMax]}
            {...axis}
            tickFormatter={(v) => v.toFixed(2)}
            label={{
              value: 'Mean predicted probability',
              position: 'insideBottom',
              offset: -10,
              fontSize: 11,
              fill: 'var(--subtle-foreground)',
            }}
          />
          <YAxis
            type="number"
            domain={[0, domainMax]}
            {...axis}
            tickFormatter={(v) => v.toFixed(2)}
            width={44}
            label={{
              value: 'Observed fraud rate',
              angle: -90,
              position: 'insideLeft',
              offset: 12,
              fontSize: 11,
              fill: 'var(--subtle-foreground)',
            }}
          />
          <ReferenceLine
            segment={[
              { x: 0, y: 0 },
              { x: domainMax, y: domainMax },
            ]}
            stroke="var(--subtle-foreground)"
            strokeDasharray="4 4"
          />
          <Tooltip
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  rows={[
                    {
                      label: 'Mean predicted',
                      value: fmtNum(payload[0].payload.mean_predicted as number, 4),
                    },
                    {
                      label: 'Observed rate',
                      value: fmtNum(payload[0].payload.fraction_positive as number, 4),
                    },
                  ]}
                />
              ) : null
            }
          />
          <Line
            dataKey="fraction_positive"
            stroke="var(--series-legit)"
            strokeWidth={2}
            dot={{ r: 4, fill: 'var(--series-legit)', stroke: 'var(--card)', strokeWidth: 2 }}
            isAnimationActive={animate}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

const CM_CELLS = [
  {
    key: 'tn',
    row: 'Actual legitimate',
    col: 'Predicted legitimate',
    good: true,
    desc: 'Legitimate transactions correctly allowed.',
  },
  {
    key: 'fp',
    row: 'Actual legitimate',
    col: 'Predicted fraud',
    good: false,
    desc: 'False alarms: legitimate customers flagged for review.',
  },
  {
    key: 'fn',
    row: 'Actual fraud',
    col: 'Predicted legitimate',
    good: false,
    desc: 'Missed fraud: the costliest error for the card issuer.',
  },
  { key: 'tp', row: 'Actual fraud', col: 'Predicted fraud', good: true, desc: 'Fraud correctly caught.' },
] as const

export function ConfusionMatrixView({ cm }: { cm: ConfusionMatrix }) {
  const [mode, setMode] = useState<'count' | 'row'>('count')
  const [active, setActive] = useState<keyof ConfusionMatrix>('tp')
  const rowTotals = { legit: cm.tn + cm.fp, fraud: cm.fn + cm.tp }
  const val = (k: keyof ConfusionMatrix) => {
    const total = k === 'tn' || k === 'fp' ? rowTotals.legit : rowTotals.fraud
    return mode === 'count' ? fmtInt(cm[k]) : fmtPct(total ? cm[k] / total : 0, 2)
  }
  const activeCell = CM_CELLS.find((c) => c.key === active)!
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Tabs value={mode} onValueChange={(v) => setMode(v as 'count' | 'row')}>
          <TabsList>
            <TabsTrigger value="count">Counts</TabsTrigger>
            <TabsTrigger value="row">Row %</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr] gap-2 text-xs">
        <div />
        <div className="text-muted-foreground text-center font-medium">Predicted legitimate</div>
        <div className="text-muted-foreground text-center font-medium">Predicted fraud</div>
        {(['legit', 'fraud'] as const).map((row) => (
          <div key={row} className="contents">
            <div className="text-muted-foreground flex items-center pr-2 font-medium [writing-mode:horizontal-tb]">
              {row === 'legit' ? 'Actual legitimate' : 'Actual fraud'}
            </div>
            {CM_CELLS.filter((c) => c.row.endsWith(row === 'legit' ? 'legitimate' : 'fraud')).map((c) => (
              <button
                key={c.key}
                type="button"
                onMouseEnter={() => setActive(c.key)}
                onFocus={() => setActive(c.key)}
                onClick={() => setActive(c.key)}
                aria-pressed={active === c.key}
                className={cn(
                  'focus-visible:ring-ring/50 flex h-24 flex-col items-center justify-center rounded-lg border transition-all outline-none focus-visible:ring-2',
                  c.good ? 'bg-success/[0.08] border-success/25' : 'bg-danger/[0.08] border-danger/25',
                  active === c.key && 'ring-foreground/40 ring-2',
                )}
              >
                <span className="tabular text-xl font-semibold">{val(c.key)}</span>
                <span className="text-muted-foreground mt-1 text-[10px] font-medium tracking-wide uppercase">
                  {c.key}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="bg-elevated/60 rounded-lg border px-3 py-2 text-xs leading-relaxed">
        <span className="font-medium">{activeCell.key.toUpperCase()} · </span>
        {activeCell.desc}
      </p>
    </div>
  )
}
