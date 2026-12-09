import type { PredictedLabel, RiskBucket, RiskCategory } from '@/types/api'

export const RISK_META: Record<
  RiskCategory,
  { label: string; color: string; badge: 'success' | 'warning' | 'danger' }
> = {
  low: { label: 'Low risk', color: 'var(--success)', badge: 'success' },
  medium: { label: 'Uncertain', color: 'var(--warning)', badge: 'warning' },
  high: { label: 'High risk', color: 'var(--danger)', badge: 'danger' },
}

export const LABEL_META: Record<PredictedLabel, { label: string; badge: 'success' | 'danger' }> = {
  fraud: { label: 'Predicted fraud', badge: 'danger' },
  legitimate: { label: 'Predicted legitimate', badge: 'success' },
}

export interface RiskCapture {
  /** Labelled fraud cases across all bands. */
  totalFraud: number
  /** Transactions at or above the decision threshold (the high-risk band). */
  flagged: number
  /** Labelled fraud inside the high-risk band. */
  caught: number
  /** Labelled fraud in the uncertain band: candidates for manual review. */
  review: number
  /** Labelled fraud in the low-risk band: missed by the model. */
  missed: number
  /** caught / totalFraud, or null when there is no labelled fraud. */
  captureRate: number | null
  /** caught / flagged, or null when nothing was flagged. */
  alertPrecision: number | null
}

/** Summarise how the model's risk bands line up with the dataset labels. */
export function riskCapture(buckets: RiskBucket[]): RiskCapture {
  const by = (c: RiskCategory) => buckets.find((b) => b.category === c)
  const caught = by('high')?.actual_fraud ?? 0
  const flagged = by('high')?.count ?? 0
  const review = by('medium')?.actual_fraud ?? 0
  const missed = by('low')?.actual_fraud ?? 0
  const totalFraud = buckets.reduce((s, b) => s + b.actual_fraud, 0)
  return {
    totalFraud,
    flagged,
    caught,
    review,
    missed,
    captureRate: totalFraud ? caught / totalFraud : null,
    alertPrecision: flagged ? caught / flagged : null,
  }
}
