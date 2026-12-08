import { FlaskConical } from 'lucide-react'

import { useActiveDataset, useHealth } from '@/hooks/useApi'

/** Persistent notice whenever synthetic data or a demo model is in use. */
export function DemoBanner() {
  const { data } = useHealth()
  const { dataset } = useActiveDataset()
  if (!data) return null
  const synthetic = dataset === 'synthetic'
  const demoModel = data.is_demo_model === true
  if (!synthetic && !demoModel) return null
  const parts = [
    synthetic && 'You are viewing clearly labelled synthetic transactions, not real records.',
    demoModel &&
      'The active model is a demo model trained on synthetic data — its predictions and metrics are illustrative only.',
  ].filter(Boolean)
  return (
    <div className="no-print border-warning/25 bg-warning/[0.07] text-foreground mb-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-xs">
      <FlaskConical className="text-warning mt-0.5 size-4 shrink-0" />
      <div className="leading-relaxed">
        <span className="font-medium">Demo mode. </span>
        {parts.join(' ')}
        {synthetic &&
          data.datasets.includes('kaggle') &&
          ' Switch to the Kaggle dataset from the dataset selector.'}
      </div>
    </div>
  )
}
