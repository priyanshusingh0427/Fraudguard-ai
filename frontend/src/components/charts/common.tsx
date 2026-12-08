import { Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { InfoTip } from '@/components/shared/info-tip'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { usePreferences } from '@/context/preferences'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'

export const SERIES = {
  legit: 'var(--series-legit)',
  fraud: 'var(--series-fraud)',
  third: 'var(--series-3)',
  fourth: 'var(--series-4)',
} as const

/** Ordered categorical palette (fixed order, never cycled beyond 4). */
export const CATEGORICAL = [SERIES.legit, SERIES.fraud, SERIES.third, SERIES.fourth]

export function useChartSettings() {
  const { prefs } = usePreferences()
  const reduced = useReducedMotion()
  return {
    animate: prefs.chartAnimations && !reduced,
    grid: prefs.chartGrid,
    axis: { tickLine: false, axisLine: false, fontSize: 11 } as const,
  }
}

export interface TooltipRow {
  label: string
  value: ReactNode
  color?: string
}

export function TooltipBox({ title, rows }: { title?: ReactNode; rows: TooltipRow[] }) {
  return (
    <div className="bg-elevated/95 min-w-36 rounded-lg border px-3 py-2 text-xs shadow-[var(--shadow-pop)] backdrop-blur">
      {title != null && <div className="text-foreground mb-1.5 font-medium">{title}</div>}
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground flex items-center gap-1.5">
              {r.color && <span className="size-2 rounded-[3px]" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="text-foreground tabular font-medium">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      {items.map((i) => (
        <span key={i.label} className="text-muted-foreground inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

/** Card wrapper for every chart, with an optional accessible table view. */
export function ChartCard({
  title,
  description,
  info,
  actions,
  legend,
  table,
  className,
  contentClassName,
  children,
}: {
  title: string
  description?: ReactNode
  info?: ReactNode
  actions?: ReactNode
  legend?: ReactNode
  table?: { columns: string[]; rows: (string | number)[][] }
  className?: string
  contentClassName?: string
  children: ReactNode
}) {
  const [showTable, setShowTable] = useState(false)
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-1.5">
            {title}
            {info && <InfoTip>{info}</InfoTip>}
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {table && (
            <button
              type="button"
              onClick={() => setShowTable((s) => !s)}
              aria-pressed={showTable}
              aria-label={showTable ? 'Show chart' : 'Show data table'}
              title={showTable ? 'Show chart' : 'Show data table'}
              className={cn(
                'text-subtle-foreground hover:text-foreground hover:bg-elevated inline-flex size-7 items-center justify-center rounded-md transition-colors',
                showTable && 'bg-elevated text-foreground',
              )}
            >
              <Table2 className="size-3.5" />
            </button>
          )}
        </div>
      </CardHeader>
      <CardContent className={cn('flex flex-1 flex-col gap-3', contentClassName)}>
        {legend && !showTable && <div>{legend}</div>}
        {showTable && table ? (
          <div className="max-h-72 scrollbar-thin overflow-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-elevated sticky top-0">
                <tr>
                  {table.columns.map((c) => (
                    <th key={c} className="text-muted-foreground px-3 py-2 text-left font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    {r.map((v, j) => (
                      <td key={j} className="tabular px-3 py-1.5">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}
