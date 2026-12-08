import type { PredictedLabel, RiskCategory } from '@/types/api'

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
