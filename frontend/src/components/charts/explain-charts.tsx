import { useMemo, useState } from 'react'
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

import type { BeeswarmPoint, FeatureContribution, ShapImportance } from '@/types/api'
import { fmtNum } from '@/utils/format'

import { SERIES, TooltipBox, useChartSettings } from './common'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Recharts tooltip payloads are untyped row objects
type TipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: any }> }

export const outputSpaceLabel = (s: string) => (s === 'log_odds' ? 'log-odds' : 'probability')

/** Diverging bars: positive SHAP pushes towards fraud (rose), negative towards legitimate (blue). */
export function ContributionChart({
  contributions,
  outputSpace,
  topK = 12,
}: {
  contributions: FeatureContribution[]
  outputSpace: string
  topK?: number
}) {
  const { animate, grid, axis } = useChartSettings()
  const data = contributions.slice(0, topK).map((c) => ({ ...c, label: c.feature }))
  const height = Math.max(200, data.length * 26 + 40)
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, bottom: 4, left: 0 }}
          barCategoryGap={5}
        >
          {grid && <CartesianGrid horizontal={false} strokeDasharray="3 3" />}
          <XAxis type="number" {...axis} tickFormatter={(v) => fmtNum(v, 2)} />
          <YAxis type="category" dataKey="label" {...axis} width={64} />
          <ReferenceLine x={0} stroke="var(--subtle-foreground)" />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }: TipProps) => {
              if (!active || !payload?.length) return null
              const p = payload[0].payload as unknown as FeatureContribution
              return (
                <TooltipBox
                  title={p.feature}
                  rows={[
                    { label: 'Feature value', value: fmtNum(p.value, 4) },
                    {
                      label: `SHAP (${outputSpaceLabel(outputSpace)})`,
                      value: `${p.contribution > 0 ? '+' : ''}${fmtNum(p.contribution, 4)}`,
                      color: p.contribution > 0 ? SERIES.fraud : SERIES.legit,
                    },
                    {
                      label: 'Effect',
                      value: p.contribution > 0 ? 'Pushes towards fraud' : 'Pushes towards legitimate',
                    },
                  ]}
                />
              )
            }}
          />
          <Bar dataKey="contribution" isAnimationActive={animate} radius={4}>
            {data.map((d) => (
              <Cell key={d.feature} fill={d.contribution > 0 ? SERIES.fraud : SERIES.legit} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Waterfall from the model's base value to its raw output, top-k features + "other features". */
export function WaterfallChart({
  baseValue,
  contributions,
  outputSpace,
  topK = 10,
}: {
  baseValue: number
  contributions: FeatureContribution[]
  outputSpace: string
  topK?: number
}) {
  const steps = useMemo(() => {
    const top = contributions.slice(0, topK)
    const rest = contributions.slice(topK).reduce((s, c) => s + c.contribution, 0)
    const items = [
      ...top.map((c) => ({ name: c.feature, delta: c.contribution, value: c.value as number | null })),
    ]
    if (contributions.length > topK)
      items.push({ name: `${contributions.length - topK} other features`, delta: rest, value: null })
    let running = baseValue
    return items.map((it) => {
      const start = running
      running += it.delta
      return { ...it, start, end: running }
    })
  }, [baseValue, contributions, topK])

  const final = steps.length ? steps[steps.length - 1].end : baseValue
  const all = [baseValue, final, ...steps.flatMap((s) => [s.start, s.end])]
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const pad = (hi - lo) * 0.06 || 0.1
  const min = lo - pad
  const span = hi + pad - min
  const x = (v: number) => ((v - min) / span) * 100
  const [hover, setHover] = useState<number | null>(null)

  return (
    <div className="space-y-1.5 text-xs">
      <Row label="Base value (average model output)">
        <Marker at={x(baseValue)} text={fmtNum(baseValue, 3)} />
      </Row>
      {steps.map((s, i) => {
        const left = x(Math.min(s.start, s.end))
        const width = Math.max(Math.abs(x(s.end) - x(s.start)), 0.4)
        const pos = s.delta > 0
        return (
          <Row key={s.name} label={s.name} onHover={(h) => setHover(h ? i : null)}>
            <div
              className="absolute top-1/2 h-4 -translate-y-1/2 rounded-[4px] transition-opacity"
              style={{
                left: `${left}%`,
                width: `${width}%`,
                background: pos ? SERIES.fraud : SERIES.legit,
                opacity: hover == null || hover === i ? 1 : 0.4,
              }}
            />
            <span
              className="text-muted-foreground tabular absolute top-1/2 -translate-y-1/2 text-[10px]"
              style={pos ? { left: `calc(${left + width}% + 4px)` } : { right: `calc(${100 - left}% + 4px)` }}
            >
              {pos ? '+' : ''}
              {fmtNum(s.delta, 3)}
            </span>
          </Row>
        )
      })}
      <Row label={`Model output (${outputSpaceLabel(outputSpace)})`} strong>
        <Marker at={x(final)} text={fmtNum(final, 3)} strong />
      </Row>
      {hover != null && steps[hover]?.value != null && (
        <p className="text-muted-foreground pt-1 text-[11px]">
          {steps[hover].name} = {fmtNum(steps[hover].value, 4)}
        </p>
      )}
    </div>
  )
}

function Row({
  label,
  children,
  strong,
  onHover,
}: {
  label: string
  children: React.ReactNode
  strong?: boolean
  onHover?: (h: boolean) => void
}) {
  return (
    <div
      className="grid grid-cols-[minmax(90px,150px)_1fr] items-center gap-3"
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
    >
      <span className={strong ? 'truncate font-medium' : 'text-muted-foreground truncate'} title={label}>
        {label}
      </span>
      <div className="bg-elevated/40 relative h-6 rounded-md">{children}</div>
    </div>
  )
}

function Marker({ at, text, strong }: { at: number; text: string; strong?: boolean }) {
  return (
    <>
      <div
        className={`absolute top-0.5 bottom-0.5 w-[2px] rounded ${strong ? 'bg-foreground' : 'bg-subtle-foreground'}`}
        style={{ left: `${at}%` }}
      />
      <span
        className="tabular absolute top-1/2 -translate-y-1/2 text-[10px] font-medium"
        style={at > 70 ? { right: `calc(${100 - at}% + 6px)` } : { left: `calc(${at}% + 6px)` }}
      >
        {text}
      </span>
    </>
  )
}

export function ImportanceChart({ data, topK = 15 }: { data: ShapImportance[]; topK?: number }) {
  const { animate, grid, axis } = useChartSettings()
  const rows = data.slice(0, topK)
  const height = Math.max(220, rows.length * 24 + 30)
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 0, right: 48, bottom: 0, left: 0 }}
          barCategoryGap={4}
        >
          {grid && <CartesianGrid horizontal={false} strokeDasharray="3 3" />}
          <XAxis type="number" {...axis} tickFormatter={(v) => fmtNum(v, 2)} />
          <YAxis type="category" dataKey="feature" {...axis} width={56} />
          <Tooltip
            cursor={{ fill: 'var(--elevated)', opacity: 0.5 }}
            content={({ active, payload }: TipProps) =>
              active && payload?.length ? (
                <TooltipBox
                  title={payload[0].payload.feature as string}
                  rows={[
                    { label: 'Mean |SHAP|', value: fmtNum(payload[0].payload.mean_abs_shap as number, 4) },
                    { label: 'Mean SHAP', value: fmtNum(payload[0].payload.mean_shap as number, 4) },
                  ]}
                />
              ) : null
            }
          />
          <Bar
            dataKey="mean_abs_shap"
            fill="var(--series-3)"
            radius={[0, 4, 4, 0]}
            isAnimationActive={animate}
            label={{
              position: 'right',
              fontSize: 10,
              fill: 'var(--muted-foreground)',
              formatter: (v: unknown) => fmtNum(Number(v), 3),
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** SHAP summary (beeswarm): each dot is one test transaction; colour = feature value (sequential, low→high). */
export function Beeswarm({
  rows,
  outputSpace,
}: {
  rows: { feature: string; points: BeeswarmPoint[] }[]
  outputSpace: string
}) {
  const [tip, setTip] = useState<{ x: number; y: number; f: string; p: BeeswarmPoint } | null>(null)
  const all = rows.flatMap((r) => r.points.map((p) => p.shap))
  const lo = Math.min(0, ...all)
  const hi = Math.max(0, ...all)
  const span = hi - lo || 1
  const W = 1000
  const rowH = 28
  const left = 70
  const right = 16
  const H = rows.length * rowH + 30
  const sx = (v: number) => left + ((v - lo) / span) * (W - left - right)
  // Deterministic jitter so the plot does not reshuffle on re-render.
  const jitter = (i: number, j: number) => ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) * 9

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="SHAP summary plot">
        <line
          x1={sx(0)}
          x2={sx(0)}
          y1={0}
          y2={H - 26}
          stroke="var(--subtle-foreground)"
          strokeDasharray="4 4"
        />
        {rows.map((r, i) => (
          <g key={r.feature} transform={`translate(0, ${i * rowH + rowH / 2})`}>
            <text x={left - 10} y={4} textAnchor="end" fontSize={12} fill="var(--muted-foreground)">
              {r.feature}
            </text>
            {r.points.map((p, j) => (
              <circle
                key={j}
                cx={sx(p.shap)}
                cy={jitter(i, j)}
                r={3.2}
                fill="var(--series-3)"
                fillOpacity={0.15 + p.normalized * 0.85}
                onMouseEnter={(e) => {
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
                  setTip({ x: e.clientX - box.left, y: e.clientY - box.top, f: r.feature, p })
                }}
                onMouseLeave={() => setTip(null)}
              />
            ))}
          </g>
        ))}
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <text key={t} x={sx(t)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--subtle-foreground)">
            {fmtNum(t, 2)}
          </text>
        ))}
      </svg>
      {tip && (
        <div className="pointer-events-none absolute z-10" style={{ left: tip.x + 12, top: tip.y + 12 }}>
          <TooltipBox
            title={tip.f}
            rows={[
              { label: 'Feature value', value: fmtNum(tip.p.value, 3) },
              { label: `SHAP (${outputSpaceLabel(outputSpace)})`, value: fmtNum(tip.p.shap, 4) },
            ]}
          />
        </div>
      )}
      <div className="text-subtle-foreground mt-2 flex flex-wrap items-center gap-3 text-[11px]">
        <span>
          SHAP value ({outputSpaceLabel(outputSpace)}): left = towards legitimate, right = towards fraud
        </span>
        <span className="ml-auto flex items-center gap-2">
          Feature value: low
          <span
            className="h-2 w-24 rounded-full"
            style={{
              background:
                'linear-gradient(90deg, color-mix(in srgb, var(--series-3) 15%, transparent), var(--series-3))',
            }}
          />
          high
        </span>
      </div>
    </div>
  )
}
