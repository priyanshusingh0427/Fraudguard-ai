import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { ContributionChart, outputSpaceLabel, WaterfallChart } from '@/components/charts/explain-charts'
import { ProbabilityGauge } from '@/components/charts/gauge'
import { DemoModelBadge, PredictionBadge, RiskBadge, SyntheticBadge } from '@/components/shared/badges'
import { InfoTip } from '@/components/shared/info-tip'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useActiveDataset, useHealth, useInvalidateAfterPrediction } from '@/hooks/useApi'
import { cn } from '@/lib/utils'
import { api, ApiError, errorMessage } from '@/services/api'
import {
  FEATURES,
  type BatchPredictionResponse,
  type PredictionResponse,
  type TransactionFeatures,
} from '@/types/api'
import { downloadBlob, filenameFromHeader, toCsv } from '@/utils/download'
import { fmtAmount, fmtDuration, fmtElapsed, fmtInt, fmtNum, fmtPct, fmtProb } from '@/utils/format'

const PCA = FEATURES.filter((f) => f.startsWith('V'))

const num = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => !Number.isNaN(Number(v)), `${label} must be a number`)
    .refine((v) => Number(v) >= min && Number(v) <= max, `${label} must be between ${min} and ${max}`)

const schema = z.object(
  Object.fromEntries(
    FEATURES.map((f) => [
      f,
      f === 'Time'
        ? num(0, 10_000_000, 'Time')
        : f === 'Amount'
          ? num(0, 1_000_000, 'Amount')
          : num(-100, 100, f),
    ]),
  ) as Record<(typeof FEATURES)[number], ReturnType<typeof num>>,
)
type FormValues = Record<(typeof FEATURES)[number], string>

const EMPTY: FormValues = Object.fromEntries(
  FEATURES.map((f) => [f, f === 'Time' || f === 'Amount' ? '' : '0']),
) as FormValues

export default function DetectionPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'batch' ? 'batch' : 'single'
  return (
    <>
      <PageHeader
        title="Fraud Detection"
        description="Score transactions with the deployed model. Inputs are the dataset's 30 anonymised features — never card numbers or personal data."
      />
      <Tabs
        value={tab}
        onValueChange={(v) => setParams(v === 'batch' ? { tab: 'batch' } : {}, { replace: true })}
      >
        <TabsList className="mb-5">
          <TabsTrigger value="single">
            <ScanSearch /> Single transaction
          </TabsTrigger>
          <TabsTrigger value="batch">
            <FileSpreadsheet /> Batch (CSV)
          </TabsTrigger>
        </TabsList>
        <TabsContent value="single">
          <SingleDetection />
        </TabsContent>
        <TabsContent value="batch">
          <BatchDetection />
        </TabsContent>
      </Tabs>
    </>
  )
}

/* ------------------------------------------------------------------ single */

function SingleDetection() {
  const { dataset } = useActiveDataset()
  const health = useHealth()
  const invalidate = useInvalidateAfterPrediction()
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [sampleInfo, setSampleInfo] = useState<{ id: string; synthetic: boolean; actual: number } | null>(
    null,
  )
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY, mode: 'onBlur' })
  const { register, handleSubmit, reset, formState } = form

  const predict = useMutation({
    mutationFn: (f: TransactionFeatures) => api.predict(f),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error('Prediction failed', { description: errorMessage(e) }),
  })

  const loadSample = async (label: 'fraud' | 'legitimate') => {
    try {
      const s = await api.sample(dataset, label)
      reset(Object.fromEntries(FEATURES.map((f) => [f, String(s.features[f])])) as FormValues)
      setSampleInfo({ id: s.transaction_id, synthetic: s.is_synthetic, actual: s.actual_class })
      setAdvancedOpen(true)
      predict.reset()
      toast.success(`Loaded ${s.transaction_id}`, {
        description: `${s.is_synthetic ? 'Synthetic' : 'Real dataset'} record labelled ${s.actual_class ? 'fraud' : 'legitimate'}.`,
      })
    } catch (e) {
      toast.error('Could not load a sample', { description: errorMessage(e) })
    }
  }

  const onReset = () => {
    reset(EMPTY)
    setSampleInfo(null)
    predict.reset()
  }

  const onSubmit = (values: FormValues) => {
    const features = Object.fromEntries(FEATURES.map((f) => [f, Number(values[f])])) as TransactionFeatures
    predict.mutate(features)
  }

  const errors = formState.errors
  const pcaErrors = PCA.filter((v) => errors[v]).length
  const modelMissing = health.data && !health.data.model_loaded

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <Card className="self-start">
        <CardHeader>
          <div>
            <CardTitle>Transaction features</CardTitle>
            <CardDescription>
              The model uses all 30 features. Amount and Time alone are not enough for a meaningful
              prediction.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
            {sampleInfo && (
              <div className="bg-elevated/50 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                <span className="text-muted-foreground">Loaded</span>
                <span className="font-mono">{sampleInfo.id}</span>
                {sampleInfo.synthetic && <SyntheticBadge />}
                <span className="text-muted-foreground ml-auto">
                  dataset label:{' '}
                  <span className="text-foreground font-medium">
                    {sampleInfo.actual ? 'fraud' : 'legitimate'}
                  </span>
                </span>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldInput
                label="Transaction amount"
                name="Amount"
                hint="Currency is not specified in the dataset."
                register={register}
                error={errors.Amount?.message}
              />
              <FieldInput
                label="Time (seconds)"
                name="Time"
                hint="Seconds since the first transaction (0 – 172,792 in the dataset)."
                register={register}
                error={errors.Time?.message}
              />
            </div>

            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen} className="rounded-xl border">
              <CollapsibleTrigger className="hover:bg-elevated/40 flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium">
                    Advanced · anonymised PCA features (V1–V28)
                    {pcaErrors > 0 && <Badge variant="danger">{pcaErrors} invalid</Badge>}
                  </div>
                  <div className="text-subtle-foreground mt-0.5 text-xs">
                    Principal components of undisclosed original attributes. 0 = training-set average.
                  </div>
                </div>
                <ChevronDown
                  className={cn(
                    'text-muted-foreground size-4 transition-transform',
                    advancedOpen && 'rotate-180',
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t px-4 pt-3 pb-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {PCA.map((v) => (
                    <div key={v} className="space-y-1">
                      <Label htmlFor={v}>{v}</Label>
                      <Input
                        id={v}
                        inputMode="decimal"
                        className="h-8 font-mono text-xs"
                        aria-invalid={!!errors[v]}
                        {...register(v)}
                      />
                      {errors[v] && <p className="text-danger text-[10px]">{errors[v]?.message}</p>}
                    </div>
                  ))}
                </div>
              </CollapsibleContent>
            </Collapsible>

            <div className="flex flex-wrap gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="secondary" disabled={!dataset}>
                    <Sparkles /> Load sample <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={() => loadSample('fraud')}>
                    Sample labelled fraud
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => loadSample('legitimate')}>
                    Sample labelled legitimate
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button type="button" variant="outline" onClick={onReset}>
                <RotateCcw /> Reset
              </Button>
              <Button type="submit" className="ml-auto" disabled={predict.isPending || !!modelMissing}>
                {predict.isPending ? <Loader2 className="animate-spin" /> : <ScanSearch />}
                {predict.isPending ? 'Scoring…' : 'Predict transaction'}
              </Button>
            </div>
            {modelMissing && (
              <p className="text-warning text-xs">
                No trained model is loaded on the API, so predictions are unavailable.
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      <PredictionResult result={predict.data} pending={predict.isPending} error={predict.error} />
    </div>
  )
}

function FieldInput({
  label,
  name,
  hint,
  register,
  error,
}: {
  label: string
  name: 'Amount' | 'Time'
  hint: string
  register: ReturnType<typeof useForm<FormValues>>['register']
  error?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name} className="flex items-center gap-1.5">
        {label} <InfoTip>{hint}</InfoTip>
      </Label>
      <Input
        id={name}
        inputMode="decimal"
        placeholder="0.00"
        aria-invalid={!!error}
        aria-describedby={`${name}-hint`}
        {...register(name)}
      />
      {error ? (
        <p className="text-danger text-xs">{error}</p>
      ) : (
        <p id={`${name}-hint`} className="text-subtle-foreground text-[11px]">
          {name === 'Time' ? 'e.g. 406' : 'e.g. 149.62'}
        </p>
      )}
    </div>
  )
}

function PredictionResult({
  result,
  pending,
  error,
}: {
  result?: PredictionResponse
  pending: boolean
  error: unknown
}) {
  const [view, setView] = useState<'bars' | 'waterfall'>('bars')
  if (pending) {
    return (
      <Card className="flex min-h-[420px] items-center justify-center">
        <div className="text-muted-foreground flex flex-col items-center gap-3 text-sm">
          <Loader2 className="text-primary size-8 animate-spin" />
          Scoring transaction and computing SHAP values…
        </div>
      </Card>
    )
  }
  if (!result) {
    return (
      <Card className="flex min-h-[420px] items-center justify-center">
        <EmptyState
          icon={ShieldAlert}
          title={
            error instanceof ApiError && error.status === 503 ? 'Model unavailable' : 'No prediction yet'
          }
          description={
            error
              ? errorMessage(error)
              : 'Enter all 30 features or load a sample transaction, then select “Predict transaction”.'
          }
        />
      </Card>
    )
  }
  const tone =
    result.risk_category === 'high' ? 'danger' : result.risk_category === 'medium' ? 'warning' : 'success'
  const headline =
    result.risk_category === 'high'
      ? 'Predicted fraud'
      : result.risk_category === 'medium'
        ? 'Uncertain — below the fraud threshold but elevated'
        : 'Predicted legitimate'
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <Card
        className={cn(
          'overflow-hidden',
          tone === 'danger'
            ? 'border-danger/30'
            : tone === 'warning'
              ? 'border-warning/30'
              : 'border-success/30',
        )}
      >
        <div
          className={cn(
            'h-1',
            tone === 'danger' ? 'bg-danger' : tone === 'warning' ? 'bg-warning' : 'bg-success',
          )}
        />
        <CardContent className="grid items-center gap-6 pt-5 md:grid-cols-[auto_1fr]">
          <div className="mx-auto">
            <ProbabilityGauge value={result.fraud_probability} risk={result.risk_category} size={190} />
          </div>
          <div className="space-y-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <PredictionBadge label={result.predicted_label} />
                <RiskBadge risk={result.risk_category} />
                {result.is_demo_model && <DemoModelBadge />}
              </div>
              <h2 className="mt-2 text-lg font-semibold">{headline}</h2>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <dt className="text-muted-foreground">Fraud probability</dt>
              <dd className="tabular text-right font-medium">{fmtProb(result.fraud_probability)}</dd>
              <dt className="text-muted-foreground flex items-center gap-1">
                Decision threshold{' '}
                <InfoTip>
                  Chosen on the validation split to maximise F1. Probabilities at or above it are classified
                  as fraud.
                </InfoTip>
              </dt>
              <dd className="tabular text-right">{fmtPct(result.threshold, 2)}</dd>
              <dt className="text-muted-foreground">Uncertain band starts at</dt>
              <dd className="tabular text-right">{fmtPct(result.uncertain_threshold, 2)}</dd>
              <dt className="text-muted-foreground">Model</dt>
              <dd className="text-right">{result.model_name}</dd>
              <dt className="text-muted-foreground">Model version</dt>
              <dd className="truncate text-right font-mono text-[10px]" title={result.model_version}>
                {result.model_version}
              </dd>
              <dt className="text-muted-foreground">Processing time</dt>
              <dd className="tabular text-right">{fmtDuration(result.processing_ms)}</dd>
            </dl>
          </div>
        </CardContent>
        <div className="text-muted-foreground bg-elevated/40 border-t px-5 py-3 text-[11px] leading-relaxed">
          {result.disclaimer}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Why the model scored it this way</CardTitle>
            <CardDescription>
              SHAP feature contributions in{' '}
              {result.explanation ? outputSpaceLabel(result.explanation.output_space) : ''} units (explains
              the base model before probability calibration)
            </CardDescription>
          </div>
          <Tabs value={view} onValueChange={(v) => setView(v as 'bars' | 'waterfall')}>
            <TabsList>
              <TabsTrigger value="bars">Contributions</TabsTrigger>
              <TabsTrigger value="waterfall">Waterfall</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {result.explanation ? (
            <>
              {view === 'bars' ? (
                <ContributionChart
                  contributions={result.explanation.contributions}
                  outputSpace={result.explanation.output_space}
                />
              ) : (
                <WaterfallChart
                  baseValue={result.explanation.base_value}
                  contributions={result.explanation.contributions}
                  outputSpace={result.explanation.output_space}
                />
              )}
              <div className="mt-3 flex flex-wrap gap-4 text-[11px]">
                <span className="flex items-center gap-1.5">
                  <span className="bg-series-fraud size-2.5 rounded-[3px]" /> Pushes towards fraud
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="bg-series-legit size-2.5 rounded-[3px]" /> Pushes towards legitimate
                </span>
              </div>
              <p className="text-subtle-foreground mt-2 text-[11px] leading-relaxed">
                {result.explanation.note}
              </p>
            </>
          ) : (
            <EmptyState
              title="No explanation available"
              description="The loaded model does not support SHAP explanations."
            />
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

/* ------------------------------------------------------------------ batch */

async function readPreview(file: File): Promise<{ header: string[]; rows: string[][]; lineCount: number }> {
  const text = await file.text()
  const lines = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
  const split = (l: string) => l.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
  return {
    header: split(lines[0] ?? ''),
    rows: lines.slice(1, 6).map(split),
    lineCount: Math.max(lines.length - 1, 0),
  }
}

function BatchDetection() {
  const health = useHealth()
  const invalidate = useInvalidateAfterPrediction()
  const limits = health.data?.limits
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readPreview>> | null>(null)
  const [clientError, setClientError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [query, setQuery] = useState('')
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const [page, setPage] = useState(1)

  const batch = useMutation({
    mutationFn: (f: File) => api.predictBatch(f, setProgress),
    onSuccess: (r) => {
      invalidate()
      toast.success('Batch scored', {
        description: `${fmtInt(r.summary.rows)} rows · ${fmtInt(r.summary.predicted_fraud)} flagged`,
      })
    },
    onError: (e) => toast.error('Batch prediction failed', { description: errorMessage(e) }),
  })

  const onDrop = useCallback(
    async (accepted: File[], rejected: { errors: readonly { message: string }[] }[]) => {
      batch.reset()
      setProgress(0)
      setPage(1)
      if (rejected.length) {
        setClientError(rejected[0].errors[0]?.message ?? 'File rejected')
        return
      }
      const f = accepted[0]
      if (!f) return
      const p = await readPreview(f)
      const missing = FEATURES.filter((c) => !p.header.includes(c))
      setFile(f)
      setPreview(p)
      if (missing.length) setClientError(`Missing required columns: ${missing.join(', ')}`)
      else if (limits && p.lineCount > limits.max_batch_rows)
        setClientError(
          `Too many rows (${fmtInt(p.lineCount)}). The limit is ${fmtInt(limits.max_batch_rows)}.`,
        )
      else setClientError(null)
    },
    [batch, limits],
  )

  const maxBytes = (limits?.max_upload_mb ?? 5) * 1_048_576
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    maxSize: maxBytes,
    accept: { 'text/csv': ['.csv'], 'application/vnd.ms-excel': ['.csv'] },
  })

  const downloadTemplate = async () => {
    try {
      const res = await api.templateCsv()
      downloadBlob(
        res.data,
        filenameFromHeader(res.headers['content-disposition'], 'fraudguard_batch_template.csv'),
      )
    } catch (e) {
      toast.error('Download failed', { description: errorMessage(e) })
    }
  }

  const clear = () => {
    setFile(null)
    setPreview(null)
    setClientError(null)
    batch.reset()
  }

  const result = batch.data
  const filtered = useMemo(() => {
    if (!result) return []
    const q = query.trim().toLowerCase()
    return result.results.filter(
      (r) =>
        (!onlyFlagged || r.predicted_label === 'fraud') &&
        (!q ||
          String(r.row).includes(q) ||
          r.risk_category.includes(q) ||
          r.predicted_label.includes(q) ||
          fmtAmount(r.amount).includes(q)),
    )
  }, [result, query, onlyFlagged])
  const pageSize = 20
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize)

  const downloadResults = (r: BatchPredictionResponse) => {
    const csv = toCsv(
      r.results.map((x) => ({ ...x, model_version: r.model_version, threshold: r.threshold })),
      [
        'row',
        'time',
        'amount',
        'fraud_probability',
        'predicted_label',
        'risk_category',
        'actual_class',
        'threshold',
        'model_version',
      ],
    )
    downloadBlob(csv, `fraudguard_predictions_${r.job_id.slice(0, 8)}.csv`)
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Upload transactions</CardTitle>
            <CardDescription>
              CSV with columns Time, V1–V28, Amount (optional Class). Max {limits?.max_upload_mb ?? 5} MB and{' '}
              {fmtInt(limits?.max_batch_rows ?? 10000)} rows. Files are validated and treated as untrusted
              input.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={downloadTemplate}>
            <Download /> Sample CSV template
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            {...getRootProps()}
            className={cn(
              'hover:border-primary/50 hover:bg-primary/[0.03] focus-visible:ring-ring/50 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors outline-none focus-visible:ring-2',
              isDragActive && 'border-primary bg-primary/[0.06]',
            )}
          >
            <input {...getInputProps()} aria-label="CSV file" />
            <div className="bg-elevated text-primary mb-3 flex size-11 items-center justify-center rounded-xl border">
              <FileUp className="size-5" />
            </div>
            <p className="text-sm font-medium">
              {isDragActive ? 'Drop the CSV here' : 'Drag & drop a CSV, or click to browse'}
            </p>
            <p className="text-subtle-foreground mt-1 text-xs">
              The template contains clearly labelled synthetic rows.
            </p>
          </div>

          {file && preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <FileSpreadsheet className="text-muted-foreground size-4" />
                <span className="font-medium">{file.name}</span>
                <span className="text-muted-foreground text-xs">
                  {(file.size / 1024).toFixed(1)} KB · {fmtInt(preview.lineCount)} rows ·{' '}
                  {preview.header.length} columns
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="ml-auto"
                  onClick={clear}
                  aria-label="Remove file"
                >
                  <X />
                </Button>
              </div>
              {clientError && (
                <p
                  role="alert"
                  className="border-danger/30 bg-danger/[0.06] text-danger rounded-lg border px-3 py-2 text-xs"
                >
                  {clientError}
                </p>
              )}
              <div className="rounded-lg border">
                <p className="text-subtle-foreground border-b px-3 py-2 text-[11px]">
                  Preview (first {preview.rows.length} rows)
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {preview.header.slice(0, 8).map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                      {preview.header.length > 8 && <TableHead>+{preview.header.length - 8} more</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((r, i) => (
                      <TableRow key={i}>
                        {r.slice(0, 8).map((c, j) => (
                          <TableCell key={j} className="tabular text-xs">
                            {c.length > 12 ? `${c.slice(0, 12)}…` : c}
                          </TableCell>
                        ))}
                        {preview.header.length > 8 && (
                          <TableCell className="text-subtle-foreground text-xs">…</TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {batch.isPending && (
                <div className="space-y-1.5">
                  <div className="text-muted-foreground flex justify-between text-xs">
                    <span>{progress < 100 ? 'Uploading…' : 'Scoring on the server…'}</span>
                    <span className="tabular">{progress}%</span>
                  </div>
                  <Progress value={progress} />
                </div>
              )}
              <div className="flex justify-end">
                <Button
                  onClick={() => file && batch.mutate(file)}
                  disabled={!!clientError || batch.isPending || !health.data?.model_loaded}
                >
                  {batch.isPending ? <Loader2 className="animate-spin" /> : <Upload />} Run batch prediction
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {result && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ['Rows scored', fmtInt(result.summary.rows)],
              ['Predicted fraud', fmtInt(result.summary.predicted_fraud)],
              ['Uncertain', fmtInt(result.summary.risk_counts.medium)],
              ['Mean probability', fmtPct(result.summary.mean_probability, 2)],
              ['Processing time', fmtDuration(result.processing_ms)],
            ].map(([l, v]) => (
              <Card key={l} className="p-4">
                <div className="text-muted-foreground text-xs">{l}</div>
                <div className="tabular mt-1 text-xl font-semibold">{v}</div>
              </Card>
            ))}
          </div>

          {result.drift && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-1.5">
                    Data drift check
                    <InfoTip>
                      Population Stability Index of each feature against the training data. &lt;0.1 stable,
                      0.1–0.25 moderate, &gt;0.25 significant shift.
                    </InfoTip>
                  </CardTitle>
                  <CardDescription>
                    {result.drift.available
                      ? `${result.drift.drifted_features.length} of ${result.drift.features.length} features show a significant shift.`
                      : result.drift.reason}
                  </CardDescription>
                </div>
              </CardHeader>
              {result.drift.available && (
                <CardContent className="flex flex-wrap gap-1.5">
                  {result.drift.features.slice(0, 12).map((f) => (
                    <Badge
                      key={f.feature}
                      variant={
                        f.status === 'significant'
                          ? 'danger'
                          : f.status === 'moderate'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {f.feature} · {fmtNum(f.psi, 2)}
                    </Badge>
                  ))}
                </CardContent>
              )}
            </Card>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Batch results</CardTitle>
                <CardDescription>
                  Job {result.job_id.slice(0, 8)} · threshold {fmtPct(result.threshold, 2)}
                  {result.summary.actual_fraud != null &&
                    ` · file contains ${fmtInt(result.summary.actual_fraud)} labelled fraud rows`}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {result.is_demo_model && <DemoModelBadge />}
                <Button variant="outline" size="sm" onClick={() => downloadResults(result)}>
                  <Download /> Download CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 px-0">
              <div className="flex flex-wrap items-center gap-3 px-5">
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Search row, risk or label…"
                  className="max-w-xs"
                  aria-label="Search results"
                />
                <label className="text-muted-foreground flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={onlyFlagged}
                    onChange={(e) => {
                      setOnlyFlagged(e.target.checked)
                      setPage(1)
                    }}
                    className="accent-[var(--primary)]"
                  />
                  Only predicted fraud
                </label>
                <span className="text-subtle-foreground ml-auto text-xs">{fmtInt(filtered.length)} rows</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Row</TableHead>
                    <TableHead>Elapsed time</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Fraud prob.</TableHead>
                    <TableHead>Prediction</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead className="pr-5">Actual (file)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.row}>
                      <TableCell className="pl-5 font-mono text-xs">{r.row}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{fmtElapsed(r.time)}</TableCell>
                      <TableCell className="tabular text-right">{fmtAmount(r.amount)}</TableCell>
                      <TableCell className="tabular text-right">{fmtProb(r.fraud_probability)}</TableCell>
                      <TableCell>
                        <PredictionBadge label={r.predicted_label} />
                      </TableCell>
                      <TableCell>
                        <RiskBadge risk={r.risk_category} />
                      </TableCell>
                      <TableCell className="pr-5 text-xs">
                        {r.actual_class == null ? (
                          <span className="text-subtle-foreground">—</span>
                        ) : r.actual_class ? (
                          'Fraud'
                        ) : (
                          'Legitimate'
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {filtered.length === 0 && <EmptyState title="No rows match" />}
              <div className="flex items-center justify-end gap-2 px-5 text-xs">
                <span className="text-muted-foreground">
                  Page {page} of {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  )
}
