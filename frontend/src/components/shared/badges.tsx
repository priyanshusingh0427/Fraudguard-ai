import { Beaker, CircleCheck, FlaskConical, ShieldAlert, TriangleAlert } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import type { PredictedLabel, RiskCategory, SplitName } from '@/types/api'
import { SPLIT_LABEL } from '@/utils/format'
import { RISK_META } from '@/utils/risk'

export function RiskBadge({ risk }: { risk: RiskCategory }) {
  const m = RISK_META[risk]
  const Icon = risk === 'high' ? ShieldAlert : risk === 'medium' ? TriangleAlert : CircleCheck
  return (
    <Badge variant={m.badge}>
      <Icon /> {m.label}
    </Badge>
  )
}

export function PredictionBadge({ label }: { label: PredictedLabel }) {
  return (
    <Badge variant={label === 'fraud' ? 'danger' : 'success'}>
      {label === 'fraud' ? 'Fraud' : 'Legitimate'}
    </Badge>
  )
}

/** Ground-truth label from the dataset (visually distinct from model predictions). */
export function ActualClassBadge({ value }: { value: number | null }) {
  if (value == null) return <span className="text-subtle-foreground text-xs">Unlabelled</span>
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={`size-1.5 rounded-full ${value === 1 ? 'bg-danger' : 'bg-success'}`} />
      {value === 1 ? 'Fraud' : 'Legitimate'}
    </span>
  )
}

export function SplitBadge({ split }: { split: SplitName }) {
  const variant = split === 'test' ? 'indigo' : split === 'unknown' ? 'outline' : 'secondary'
  return <Badge variant={variant}>{SPLIT_LABEL[split] ?? split}</Badge>
}

export function SyntheticBadge({ className }: { className?: string }) {
  return (
    <Badge variant="warning" className={className}>
      <FlaskConical /> Synthetic data
    </Badge>
  )
}

export function DemoModelBadge({ className }: { className?: string }) {
  return (
    <Badge variant="warning" className={className}>
      <Beaker /> Demo model
    </Badge>
  )
}
