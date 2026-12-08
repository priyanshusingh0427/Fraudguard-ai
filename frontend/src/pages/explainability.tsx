import { useMutation } from '@tanstack/react-query'
import { BrainCircuit, Info, Loader2, Shuffle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import {
  Beeswarm,
  ContributionChart,
  ImportanceChart,
  outputSpaceLabel,
  WaterfallChart,
} from '@/components/charts/explain-charts'
import { ChartCard, Legend, SERIES } from '@/components/charts/common'
import { ActualClassBadge, DemoModelBadge, PredictionBadge, SyntheticBadge } from '@/components/shared/badges'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useActiveDataset, useExplainability, useModels } from '@/hooks/useApi'
import { api, ApiError, errorMessage } from '@/services/api'
import type { Explanation, SampleTransaction } from '@/types/api'
import { fmtAmount, fmtNum, fmtProb } from '@/utils/format'

function describe(exp: Explanation, prob: number | null): string {
  const up = exp.contributions.filter((c) => c.contribution > 0).slice(0, 3)
  const down = exp.contributions.filter((c) => c.contribution < 0).slice(0, 3)
  const list = (xs: typeof up) =>
    xs.map((c) => `${c.feature} (${c.contribution > 0 ? '+' : ''}${fmtNum(c.contribution, 2)})`).join(', ')
  const parts = []
  if (prob != null) parts.push(`The model estimates a fraud probability of ${fmtProb(prob)}.`)
  if (up.length) parts.push(`The strongest factors pushing the score towards fraud were ${list(up)}.`)
  if (down.length) parts.push(`Factors pulling it towards legitimate were ${list(down)}.`)
  parts.push(
    `Starting from the model's average output of ${fmtNum(exp.base_value, 3)}, these contributions sum to ${fmtNum(exp.raw_score, 3)} in ${outputSpaceLabel(exp.output_space)} units.`,
  )
  return parts.join(' ')
}

export default function ExplainabilityPage() {
  const { data, isLoading, error, refetch } = useExplainability()
  const models = useModels()
  const { dataset } = useActiveDataset()
  const [view, setView] = useState<'bars' | 'waterfall'>('waterfall')
  const [local, setLocal] = useState<{
    sample: SampleTransaction
    exp: Explanation
    prob: number | null
    label: 'fraud' | 'legitimate' | null
  } | null>(null)

  const explainSample = useMutation({
    mutationFn: async (label: 'fraud' | 'legitimate') => {
      const sample = await api.sample(dataset, label)
      const [exp, tx] = await Promise.all([
        api.explain(sample.features),
        api.transaction(sample.transaction_id).catch(() => null),
      ])
      return {
        sample,
        exp,
        prob: tx?.prediction?.fraud_probability ?? null,
        label: tx?.prediction?.predicted_label ?? null,
      }
    },
    onSuccess: setLocal,
    onError: (e) => toast.error('Could not explain a sample', { description: errorMessage(e) }),
  })

  const header = (
    <PageHeader
      title="Explainable AI"
      description="SHAP (SHapley Additive exPlanations) shows how much each feature moved the model's output, globally and for individual transactions."
    />
  )

  if (isLoading) {
    return (
      <>
        {header}
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </>
    )
  }
  if (error || !data) {
    return (
      <>
        {header}
        <Card>
          {error instanceof ApiError && error.status === 503 ? (
            <EmptyState
              icon={BrainCircuit}
              title="No explainability artifacts"
              description="Train a model first. SHAP summaries are generated during training."
            />
          ) : (
            <ErrorState error={error} onRetry={() => refetch()} />
          )}
        </Card>
      </>
    )
  }

  const g = data.global
  const unit = outputSpaceLabel(g.output_space)

  return (
    <>
      {header}

      <Card className="border-primary/25 bg-primary/[0.04] mb-5 p-4">
        <div className="flex gap-3 text-xs leading-relaxed">
          <Info className="text-primary mt-0.5 size-4 shrink-0" />
          <div>
            <span className="font-medium">How to read these explanations. </span>
            V1–V28 are principal components produced by PCA to anonymise the original data. They cannot
            reliably be translated into real-world merchant, customer or behavioural attributes. SHAP values
            describe <em>how this model uses</em> each feature — they are statistical associations, not proven
            causes of fraud. Values are in {unit} units of the base (uncalibrated){' '}
            {models.data?.loaded?.display_name ?? 'model'}.
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <ChartCard
          className="lg:col-span-2"
          title="Global feature importance"
          description={`Mean |SHAP| over ${g.sample_size.toLocaleString()} ${g.sample_split}-split transactions`}
          actions={data.demo ? <DemoModelBadge /> : undefined}
          table={{
            columns: ['Feature', 'Mean |SHAP|', 'Mean SHAP'],
            rows: g.importance.map((i) => [i.feature, fmtNum(i.mean_abs_shap, 4), fmtNum(i.mean_shap, 4)]),
          }}
        >
          <ImportanceChart data={g.importance} />
        </ChartCard>
        <ChartCard
          className="lg:col-span-3"
          title="SHAP summary"
          description="Each dot is one test transaction: position = impact on the score, shade = feature value"
        >
          <Beeswarm rows={g.beeswarm} outputSpace={g.output_space} />
        </ChartCard>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Individual prediction explanation</CardTitle>
            <CardDescription>
              Pick a random transaction from the {dataset === 'synthetic' ? 'synthetic demo' : 'Kaggle'}{' '}
              dataset and explain the model's score.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => explainSample.mutate('fraud')}
              disabled={explainSample.isPending || !dataset}
            >
              {explainSample.isPending ? <Loader2 className="animate-spin" /> : <Shuffle />} Labelled fraud
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => explainSample.mutate('legitimate')}
              disabled={explainSample.isPending || !dataset}
            >
              <Shuffle /> Labelled legitimate
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!local ? (
            <EmptyState
              icon={BrainCircuit}
              title="No transaction selected"
              description="Choose one of the buttons above. You can also explain any transaction from the Transactions page or a manual prediction on the Fraud Detection page."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-5">
              <div className="space-y-4 lg:col-span-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-sm">{local.sample.transaction_id}</span>
                  {local.sample.is_synthetic && <SyntheticBadge />}
                </div>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-elevated/40 rounded-lg border p-3">
                    <dt className="text-subtle-foreground">Dataset label</dt>
                    <dd className="mt-1">
                      <ActualClassBadge value={local.sample.actual_class} />
                    </dd>
                  </div>
                  <div className="bg-elevated/40 rounded-lg border p-3">
                    <dt className="text-subtle-foreground">Model prediction</dt>
                    <dd className="mt-1">{local.label ? <PredictionBadge label={local.label} /> : '—'}</dd>
                  </div>
                  <div className="bg-elevated/40 rounded-lg border p-3">
                    <dt className="text-subtle-foreground">Fraud probability</dt>
                    <dd className="tabular mt-1 text-base font-semibold">{fmtProb(local.prob)}</dd>
                  </div>
                  <div className="bg-elevated/40 rounded-lg border p-3">
                    <dt className="text-subtle-foreground">Amount</dt>
                    <dd className="tabular mt-1 text-base font-semibold">
                      {fmtAmount(local.sample.features.Amount)}
                    </dd>
                  </div>
                </dl>
                <div className="rounded-lg border p-4">
                  <h4 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                    Prediction explanation
                  </h4>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {describe(local.exp, local.prob)}
                  </p>
                </div>
              </div>
              <div className="lg:col-span-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <Legend
                    items={[
                      { label: 'Increases fraud score', color: SERIES.fraud },
                      { label: 'Decreases fraud score', color: SERIES.legit },
                    ]}
                  />
                  <Tabs value={view} onValueChange={(v) => setView(v as 'bars' | 'waterfall')}>
                    <TabsList>
                      <TabsTrigger value="waterfall">Waterfall</TabsTrigger>
                      <TabsTrigger value="bars">Contributions</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
                {view === 'waterfall' ? (
                  <WaterfallChart
                    baseValue={local.exp.base_value}
                    contributions={local.exp.contributions}
                    outputSpace={local.exp.output_space}
                  />
                ) : (
                  <ContributionChart
                    contributions={local.exp.contributions}
                    outputSpace={local.exp.output_space}
                  />
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[
          {
            t: 'Positive contributions',
            d: 'Push the model output above its average, towards a fraud classification.',
          },
          {
            t: 'Negative contributions',
            d: 'Pull the output below average, towards a legitimate classification.',
          },
          {
            t: 'Calibration note',
            d: 'Deployed probabilities pass through a calibration step after the base model. SHAP explains the base model, so its raw output can differ from the final probability.',
          },
        ].map((x) => (
          <Card key={x.t} className="p-5">
            <h3 className="text-sm font-semibold">{x.t}</h3>
            <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">{x.d}</p>
          </Card>
        ))}
      </div>
    </>
  )
}
