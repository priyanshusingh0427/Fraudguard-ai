import { useQuery } from '@tanstack/react-query'
import { Brain, Database, Info, Tag } from 'lucide-react'

import { ContributionChart, outputSpaceLabel } from '@/components/charts/explain-charts'
import {
  ActualClassBadge,
  DemoModelBadge,
  PredictionBadge,
  RiskBadge,
  SplitBadge,
  SyntheticBadge,
} from '@/components/shared/badges'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useTransaction } from '@/hooks/useApi'
import { api } from '@/services/api'
import { fmtAmount, fmtElapsed, fmtNum, fmtProb } from '@/utils/format'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-elevated/40 rounded-lg border px-3 py-2.5">
      <div className="text-subtle-foreground text-[11px]">{label}</div>
      <div className="mt-0.5 text-sm font-medium">{children}</div>
    </div>
  )
}

export function TransactionDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data: tx, isLoading, error, refetch } = useTransaction(id)
  const explain = useQuery({
    queryKey: ['explain', id],
    queryFn: () => api.explain(tx!.features),
    enabled: !!tx && !!tx.prediction,
    staleTime: Infinity,
    retry: false,
  })

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 font-mono">{id}</SheetTitle>
          <SheetDescription>Transaction details, model prediction and explanation</SheetDescription>
        </SheetHeader>
        <div className="flex-1 scrollbar-thin space-y-6 overflow-y-auto p-5">
          {isLoading && (
            <div className="space-y-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-40" />
            </div>
          )}
          {error && <ErrorState error={error} onRetry={() => refetch()} />}
          {tx && (
            <>
              <div className="flex flex-wrap gap-2">
                {tx.is_synthetic && <SyntheticBadge />}
                <SplitBadge split={tx.split} />
                {tx.is_demo_model && <DemoModelBadge />}
              </div>

              <section>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                  <Database className="text-muted-foreground size-3.5" /> Transaction metadata
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <Field label="Amount">{fmtAmount(tx.amount)}</Field>
                  <Field label="Elapsed time">{fmtElapsed(tx.time)}</Field>
                  <Field label="Row in file">{tx.row.toLocaleString()}</Field>
                </div>
              </section>

              <section className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                    <Tag className="text-muted-foreground size-3.5" /> Actual label (dataset)
                  </h3>
                  <ActualClassBadge value={tx.actual_class} />
                  <p className="text-subtle-foreground mt-2 text-[11px]">
                    Ground truth provided with the dataset.
                  </p>
                </div>
                <div className="rounded-xl border p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                    <Brain className="text-muted-foreground size-3.5" /> Model prediction
                  </h3>
                  {tx.prediction ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <PredictionBadge label={tx.prediction.predicted_label} />
                        <RiskBadge risk={tx.prediction.risk_category} />
                      </div>
                      <div className="tabular text-2xl font-semibold">
                        {fmtProb(tx.prediction.fraud_probability)}
                      </div>
                      <p className="text-subtle-foreground font-mono text-[10px] break-all">
                        {tx.model_version}
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      No trained model is loaded, so no prediction is shown.
                    </p>
                  )}
                </div>
              </section>

              {tx.split === 'train' && (
                <p className="border-warning/30 bg-warning/[0.06] flex gap-2 rounded-lg border px-3 py-2 text-xs">
                  <Info className="text-warning mt-0.5 size-3.5 shrink-0" />
                  This row was part of the training data, so the prediction is not an independent estimate of
                  performance.
                </p>
              )}

              {tx.prediction && (
                <section>
                  <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                    Model explanation (SHAP)
                  </h3>
                  {explain.isLoading && <Skeleton className="h-64" />}
                  {explain.error && <ErrorState error={explain.error} />}
                  {explain.data && (
                    <>
                      <ContributionChart
                        contributions={explain.data.contributions}
                        outputSpace={explain.data.output_space}
                        topK={10}
                      />
                      <p className="text-subtle-foreground mt-2 text-[11px] leading-relaxed">
                        Bars show each feature's contribution in {outputSpaceLabel(explain.data.output_space)}{' '}
                        units. {explain.data.note}
                      </p>
                    </>
                  )}
                </section>
              )}

              <section>
                <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                  Original anonymised features
                </h3>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {Object.entries(tx.features).map(([k, v]) => (
                    <div key={k} className="bg-elevated/40 rounded-md border px-2 py-1.5">
                      <div className="text-subtle-foreground text-[10px]">{k}</div>
                      <div className="tabular truncate text-xs" title={String(v)}>
                        {k === 'Amount' ? fmtAmount(v) : fmtNum(v, 4)}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
          {!tx && !isLoading && !error && <EmptyState title="No transaction selected" />}
        </div>
      </SheetContent>
    </Sheet>
  )
}
