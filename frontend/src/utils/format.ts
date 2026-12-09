const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compact2 = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export const fmtInt = (n: number | null | undefined) => (n == null ? '—' : nf0.format(n))
export const fmtAmount = (n: number | null | undefined) => (n == null ? '—' : nf2.format(n))
export const fmtCompact = (n: number | null | undefined) => (n == null ? '—' : compact.format(n))
/** Large money totals for tight spaces: 25,162,590.01 -> "25.16M". Small values keep two decimals. */
export function fmtCompactAmount(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—'
  if (Math.abs(n) < 10_000) return nf2.format(n)
  return compact2.format(n)
}
export const fmtNum = (n: number | null | undefined, digits = 3) => (n == null ? '—' : n.toFixed(digits))

export function fmtPct(n: number | null | undefined, digits = 2): string {
  if (n == null || Number.isNaN(n)) return '—'
  return `${(n * 100).toFixed(digits)}%`
}

/** Share of a whole that never rounds a non-zero part down to "0.00%". */
export function fmtShare(n: number | null | undefined, digits = 2): string {
  if (n == null || Number.isNaN(n)) return '—'
  const floor = 10 ** -digits / 100
  if (n > 0 && n < floor) return `<${(floor * 100).toFixed(digits)}%`
  if (n < 1 && n > 1 - floor) return `>${(100 - floor * 100).toFixed(digits)}%`
  return fmtPct(n, digits)
}

/** Probability shown with adaptive precision: tiny values stay readable. */
export function fmtProb(p: number | null | undefined): string {
  if (p == null) return '—'
  if (p > 0 && p < 0.0001) return '<0.01%'
  if (p > 0.9999 && p < 1) return '>99.99%'
  return `${(p * 100).toFixed(p < 0.1 ? 2 : 1)}%`
}

/** Seconds since first transaction -> "Day 1 · 14:05:12" style label. */
export function fmtElapsed(seconds: number): string {
  const day = Math.floor(seconds / 86400) + 1
  const rem = seconds % 86400
  const h = Math.floor(rem / 3600)
  const m = Math.floor((rem % 3600) / 60)
  const s = Math.floor(rem % 60)
  return `Day ${day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function fmtDuration(ms: number | null | undefined): string {
  if (ms == null) return '—'
  if (ms < 1) return `${(ms * 1000).toFixed(0)} µs`
  if (ms < 1000) return `${ms.toFixed(ms < 10 ? 2 : 0)} ms`
  const s = ms / 1000
  return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function fmtRelative(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export const MODEL_TYPE_LABEL: Record<string, string> = {
  logistic_regression: 'Logistic Regression',
  decision_tree: 'Decision Tree',
  random_forest: 'Random Forest',
  xgboost: 'XGBoost',
  isolation_forest: 'Isolation Forest',
}

export const SPLIT_LABEL: Record<string, string> = {
  train: 'Train',
  validation: 'Validation',
  test: 'Test',
  excluded_duplicate: 'Duplicate (excluded)',
  unknown: 'Unknown',
}

export const TIME_RANGE_LABEL: Record<string, string> = {
  all: 'All 48 hours',
  day1: 'Day 1 (0–24h)',
  day2: 'Day 2 (24–48h)',
  first12h: 'First 12 hours',
  last12h: 'Last 12 hours',
}
