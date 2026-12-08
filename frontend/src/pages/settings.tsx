import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Laptop, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { DemoModelBadge, SyntheticBadge } from '@/components/shared/badges'
import { PageHeader } from '@/components/shared/page-header'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { usePreferences, type ThemePreference } from '@/context/preferences'
import { useDatasetInfo, useHealth, useModels } from '@/hooks/useApi'
import { cn } from '@/lib/utils'
import { API_BASE_URL, api, errorMessage } from '@/services/api'
import { fmtDateTime, fmtDuration, fmtInt, fmtNum, fmtPct } from '@/utils/format'

const APP_VERSION = '1.0.0'

function Row({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {description && <div className="text-muted-foreground mt-0.5 text-xs">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Info({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-xs">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 text-right break-words">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function SettingsPage() {
  const { prefs, setPref, reset } = usePreferences()
  const health = useHealth()
  const models = useModels()
  const info = useDatasetInfo()
  const qc = useQueryClient()

  const clear = useMutation({
    mutationFn: api.clearHistory,
    onSuccess: (r) => {
      toast.success('Prediction history cleared', { description: r.message })
      qc.invalidateQueries({ queryKey: ['history'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['events'] })
    },
    onError: (e) => toast.error('Could not clear history', { description: errorMessage(e) }),
  })

  const m = models.data?.loaded
  const themes: { v: ThemePreference; label: string; icon: typeof Sun }[] = [
    { v: 'dark', label: 'Dark', icon: Moon },
    { v: 'light', label: 'Light', icon: Sun },
    { v: 'system', label: 'System', icon: Laptop },
  ]

  return (
    <>
      <PageHeader
        title="Settings"
        description="Preferences are stored only in this browser. System information comes live from the API."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Appearance & display</CardTitle>
              <CardDescription>Saved locally (no account or personal data)</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y">
            <Row label="Theme" description="Dark mode is the default">
              <div
                className="bg-elevated/60 inline-flex rounded-lg border p-1"
                role="radiogroup"
                aria-label="Theme"
              >
                {themes.map((t) => (
                  <button
                    key={t.v}
                    type="button"
                    role="radio"
                    aria-checked={prefs.theme === t.v}
                    onClick={() => setPref('theme', t.v)}
                    className={cn(
                      'text-muted-foreground inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors',
                      prefs.theme === t.v && 'bg-card text-foreground shadow-sm',
                    )}
                  >
                    <t.icon className="size-3.5" /> {t.label}
                  </button>
                ))}
              </div>
            </Row>
            <Row label="Default table page size" description="Rows per page on the Transactions table">
              <Select value={String(prefs.pageSize)} onValueChange={(v) => setPref('pageSize', Number(v))}>
                <SelectTrigger className="w-32" aria-label="Default page size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 25, 50, 100].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} rows
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
            <Row
              label="Chart animations"
              description="Also disabled automatically when your OS requests reduced motion"
            >
              <Switch
                checked={prefs.chartAnimations}
                onCheckedChange={(v) => setPref('chartAnimations', v)}
                aria-label="Chart animations"
              />
            </Row>
            <Row label="Chart grid lines">
              <Switch
                checked={prefs.chartGrid}
                onCheckedChange={(v) => setPref('chartGrid', v)}
                aria-label="Chart grid lines"
              />
            </Row>
            <Row label="Collapsed sidebar">
              <Switch
                checked={prefs.sidebarCollapsed}
                onCheckedChange={(v) => setPref('sidebarCollapsed', v)}
                aria-label="Collapsed sidebar"
              />
            </Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Data & privacy</CardTitle>
              <CardDescription>Manage stored data</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y">
            <Row
              label="Reset local preferences"
              description="Restores theme, page size, chart and dataset defaults in this browser"
            >
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline">
                    <RotateCcw /> Reset
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Reset all preferences?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Theme, table, chart and dataset preferences return to their defaults. Nothing on the
                      server changes.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => {
                        reset()
                        toast.success('Preferences reset')
                      }}
                    >
                      Reset
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </Row>
            <Row
              label="Clear prediction history"
              description="Deletes every logged single and batch prediction from this deployment's database"
            >
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" disabled={clear.isPending}>
                    <Trash2 /> Clear history
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete all prediction history?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This permanently removes every logged prediction and batch job. Reports already
                      generated are kept. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => clear.mutate()}>Delete history</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </Row>
            <div className="text-muted-foreground pt-4 text-xs leading-relaxed">
              FraudGuard AI never asks for card numbers, CVVs, passwords or personal banking details.
              Prediction history stores only Time, Amount, the model output and the top explanation factors.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>API connection</CardTitle>
              <CardDescription className="font-mono">
                {API_BASE_URL || window.location.origin}/api/v1
              </CardDescription>
            </div>
            {health.data ? (
              <Badge variant={health.data.status === 'ok' ? 'success' : 'warning'}>
                {health.data.status}
              </Badge>
            ) : health.isError ? (
              <Badge variant="danger">unreachable</Badge>
            ) : null}
          </CardHeader>
          <CardContent>
            {health.data ? (
              <Info
                items={[
                  ['Application version', `${APP_VERSION} (frontend) · ${health.data.version} (API)`],
                  ['Environment', health.data.environment],
                  ['Database', health.data.database],
                  ['Uptime', fmtDuration(health.data.uptime_seconds * 1000)],
                  [
                    'Upload limits',
                    `${health.data.limits.max_upload_mb} MB · ${fmtInt(health.data.limits.max_batch_rows)} rows`,
                  ],
                  [
                    'API docs',
                    <a
                      key="d"
                      className="text-primary hover:underline"
                      href={`${API_BASE_URL}/docs`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Swagger UI
                    </a>,
                  ],
                ]}
              />
            ) : health.isError ? (
              <p className="text-danger text-xs">{errorMessage(health.error)}</p>
            ) : (
              <Skeleton className="h-28" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Model information</CardTitle>
              <CardDescription className="font-mono break-all">
                {m?.version ?? 'No model loaded'}
              </CardDescription>
            </div>
            {m?.is_demo && <DemoModelBadge />}
          </CardHeader>
          <CardContent>
            {m ? (
              <Info
                items={[
                  ['Model', m.display_name],
                  ['Imbalance strategy', m.imbalance_strategy],
                  ['Calibration', m.calibration],
                  ['Decision threshold', fmtNum(m.threshold, 4)],
                  ['Trained', fmtDateTime(m.trained_at)],
                  ['Training data', `${m.dataset.name} (${fmtInt(m.dataset.rows)} rows)`],
                  ['Test average precision', fmtNum(m.test_metrics.average_precision, 4)],
                  [
                    'Artifact SHA-256',
                    <span key="s" className="font-mono text-[10px]">
                      {m.artifact_sha256}
                    </span>,
                  ],
                  ['Registered versions', fmtInt(models.data?.registry.versions.length)],
                ]}
              />
            ) : models.isLoading ? (
              <Skeleton className="h-28" />
            ) : (
              <p className="text-muted-foreground text-xs">
                {models.data?.error ?? 'Train a model with `python -m ml.train`.'}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Dataset information</CardTitle>
              <CardDescription>Datasets loaded by the API</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            {info.data?.datasets.map((d) => (
              <div key={d.name} className="rounded-lg border p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{d.label}</span>
                  {d.is_synthetic ? <SyntheticBadge /> : <Badge variant="indigo">Real data</Badge>}
                </div>
                <Info
                  items={[
                    ['File', d.file],
                    ['Rows', fmtInt(d.rows)],
                    ['Fraud', `${fmtInt(d.fraud)} (${fmtPct(d.fraud_rate, 3)})`],
                    ['Duplicate rows', fmtInt(d.validation.duplicate_rows)],
                    ['Schema validation', d.validation.ok ? 'passed' : d.validation.errors.join('; ')],
                    [
                      'SHA-256',
                      <span key="s" className="font-mono text-[10px]">
                        {d.sha256}
                      </span>,
                    ],
                  ]}
                />
              </div>
            ))}
            {info.data &&
              Object.entries(info.data.unavailable).map(([k, v]) => (
                <div key={k} className="border-warning/30 bg-warning/[0.05] rounded-lg border p-4 text-xs">
                  <div className="mb-1 font-medium capitalize">{k} dataset not loaded</div>
                  <p className="text-muted-foreground leading-relaxed">{v}</p>
                </div>
              ))}
            {info.isLoading && <Skeleton className="h-40" />}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
