import type { RiskBucket } from '@/types/api'
import { fmtInt, fmtShare } from '@/utils/format'
import { RISK_META, riskCapture } from '@/utils/risk'

/**
 * How the model's risk bands line up with labelled fraud. Shown under the risk
 * categories chart so the empty space answers "how much fraud does it catch?".
 */
export function RiskCaptureSummary({ data }: { data: RiskBucket[] }) {
  const c = riskCapture(data)
  if (!c.totalFraud) return null
  const segments = [
    { key: 'caught', label: 'High risk', value: c.caught, color: RISK_META.high.color },
    { key: 'review', label: 'Uncertain', value: c.review, color: RISK_META.medium.color },
    { key: 'missed', label: 'Low risk', value: c.missed, color: 'var(--subtle-foreground)' },
  ]
  return (
    <section aria-label="Labelled fraud by risk band" className="mt-5 border-t pt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-medium">Where the {fmtInt(c.totalFraud)} labelled frauds land</h3>
        <span className="text-muted-foreground tabular text-xs">
          {c.captureRate == null ? '—' : fmtShare(c.captureRate, 1)} flagged
        </span>
      </div>
      <div className="bg-elevated mt-2 flex h-2.5 overflow-hidden rounded-full" aria-hidden>
        {segments.map((s) =>
          s.value ? (
            <div
              key={s.key}
              className="h-full"
              style={{ width: `${(s.value / c.totalFraud) * 100}%`, background: s.color }}
            />
          ) : null,
        )}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        {segments.map((s) => (
          <div key={s.key} className="bg-elevated/50 rounded-lg border p-2">
            <dt className="text-subtle-foreground flex items-center gap-1.5 text-[10px]">
              <span className="size-1.5 rounded-full" style={{ background: s.color }} />
              {s.label}
            </dt>
            <dd className="tabular mt-0.5 text-sm font-semibold">{fmtInt(s.value)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-subtle-foreground mt-3 text-[11px] leading-relaxed">
        {c.alertPrecision == null
          ? 'No transactions are above the threshold.'
          : `${fmtShare(c.alertPrecision, 1)} of the ${fmtInt(c.flagged)} high-risk alerts are labelled fraud.`}{' '}
        Every row is scored, including the training split, so these figures are optimistic. Held-out results
        are on Model Performance.
      </p>
    </section>
  )
}
