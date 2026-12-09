import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Download,
  Eye,
  FilterX,
  Loader2,
  Search,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { DatasetSelect } from '@/components/dashboard/dataset-select'
import { TransactionDrawer } from '@/components/dashboard/transaction-drawer'
import { ActualClassBadge, PredictionBadge, RiskBadge, SplitBadge } from '@/components/shared/badges'
import { InfoTip } from '@/components/shared/info-tip'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePreferences } from '@/context/preferences'
import { useActiveDataset, useHealth, useTransactions } from '@/hooks/useApi'
import { useDebounce } from '@/hooks/useDebounce'
import { api, errorMessage } from '@/services/api'
import type { PredictedLabel, RiskCategory, TransactionQuery, TransactionSummary } from '@/types/api'
import { downloadBlob, filenameFromHeader } from '@/utils/download'
import { fmtAmount, fmtElapsed, fmtInt, fmtProb } from '@/utils/format'

const SORTABLE: Record<string, TransactionQuery['sort_by']> = {
  id: 'id',
  time: 'time',
  amount: 'amount',
  probability: 'probability',
}
const COLUMN_LABELS: Record<string, string> = {
  id: 'Transaction ID',
  time: 'Elapsed time',
  amount: 'Amount',
  probability: 'Fraud probability',
  prediction: 'Prediction',
  risk: 'Risk',
  actual: 'Actual class',
  split: 'Split',
}

function FilterSelect<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T | 'all'
  onChange: (v: T | 'all') => void
  options: { value: T; label: string }[]
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T | 'all')}>
      <SelectTrigger size="sm" aria-label={label} className="min-w-36">
        <span className="text-subtle-foreground">{label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default function TransactionsPage() {
  const { dataset } = useActiveDataset()
  const health = useHealth()
  const { prefs } = usePreferences()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const [actual, setActual] = useState<PredictedLabel | 'all'>('all')
  const [predicted, setPredicted] = useState<PredictedLabel | 'all'>('all')
  const [risk, setRisk] = useState<RiskCategory | 'all'>('all')
  const [split, setSplit] = useState<string>('all')
  const [amountMin, setAmountMin] = useState('')
  const [amountMax, setAmountMax] = useState('')
  const [prob, setProb] = useState<[number, number]>([0, 100])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(prefs.pageSize)
  const [sorting, setSorting] = useState<SortingState>(() => [
    params.get('sort') === 'risk' ? { id: 'probability', desc: true } : { id: 'time', desc: true },
  ])
  const [visibility, setVisibility] = useState<VisibilityState>({})
  const [exporting, setExporting] = useState(false)
  const selected = params.get('tx')

  const debouncedSearch = useDebounce(search, 300)
  const debouncedProb = useDebounce(prob, 300)
  const debouncedMin = useDebounce(amountMin, 400)
  const debouncedMax = useDebounce(amountMax, 400)

  // Reset to page 1 whenever a filter changes.
  useEffect(
    () => setPage(1),
    [
      debouncedSearch,
      actual,
      predicted,
      risk,
      split,
      debouncedMin,
      debouncedMax,
      debouncedProb,
      dataset,
      pageSize,
    ],
  )

  const sort = sorting[0]
  const query: TransactionQuery = {
    dataset,
    page,
    page_size: pageSize,
    search: debouncedSearch || undefined,
    actual: actual === 'all' ? undefined : actual,
    predicted: predicted === 'all' ? undefined : predicted,
    risk: risk === 'all' ? undefined : risk,
    split: split === 'all' ? undefined : split,
    amount_min: debouncedMin !== '' && !Number.isNaN(Number(debouncedMin)) ? Number(debouncedMin) : undefined,
    amount_max: debouncedMax !== '' && !Number.isNaN(Number(debouncedMax)) ? Number(debouncedMax) : undefined,
    prob_min: debouncedProb[0] > 0 ? debouncedProb[0] / 100 : undefined,
    prob_max: debouncedProb[1] < 100 ? debouncedProb[1] / 100 : undefined,
    sort_by: sort ? SORTABLE[sort.id] : 'time',
    sort_dir: sort?.desc === false ? 'asc' : 'desc',
  }
  const { data, isLoading, isFetching, error, refetch } = useTransactions(query)
  const hasModel = !!health.data?.model_loaded

  const openTx = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('tx', id)
    else next.delete('tx')
    setParams(next, { replace: true })
  }

  const columns = useMemo<ColumnDef<TransactionSummary>[]>(
    () => [
      {
        id: 'id',
        header: 'Transaction ID',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.id}</span>,
      },
      {
        id: 'time',
        header: 'Elapsed time',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">{fmtElapsed(row.original.time)}</span>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        cell: ({ row }) => <span className="tabular">{fmtAmount(row.original.amount)}</span>,
        meta: { align: 'right' },
      },
      {
        id: 'probability',
        header: 'Fraud probability',
        cell: ({ row }) => (
          <span className="tabular">
            {row.original.prediction ? fmtProb(row.original.prediction.fraud_probability) : '—'}
          </span>
        ),
        meta: { align: 'right' },
      },
      {
        id: 'prediction',
        header: 'Prediction',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.prediction ? (
            <PredictionBadge label={row.original.prediction.predicted_label} />
          ) : (
            <span className="text-subtle-foreground text-xs">No model</span>
          ),
      },
      {
        id: 'risk',
        header: 'Risk',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.prediction ? <RiskBadge risk={row.original.prediction.risk_category} /> : '—',
      },
      {
        id: 'actual',
        header: 'Actual class',
        enableSorting: false,
        cell: ({ row }) => <ActualClassBadge value={row.original.actual_class} />,
      },
      {
        id: 'split',
        header: 'Split',
        enableSorting: false,
        cell: ({ row }) => <SplitBadge split={row.original.split} />,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`View details of ${row.original.id}`}
            onClick={() => openTx(row.original.id)}
          >
            <Eye />
          </Button>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params],
  )

  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    state: { sorting, columnVisibility: visibility },
    onSortingChange: (u) => {
      setSorting(u)
      setPage(1)
    },
    onColumnVisibilityChange: setVisibility,
    manualSorting: true,
    manualPagination: true,
    enableSortingRemoval: false,
    pageCount: data?.pages ?? -1,
    getCoreRowModel: getCoreRowModel(),
  })

  const filtersActive =
    !!search ||
    actual !== 'all' ||
    predicted !== 'all' ||
    risk !== 'all' ||
    split !== 'all' ||
    !!amountMin ||
    !!amountMax ||
    prob[0] > 0 ||
    prob[1] < 100

  const clearFilters = () => {
    setSearch('')
    setActual('all')
    setPredicted('all')
    setRisk('all')
    setSplit('all')
    setAmountMin('')
    setAmountMax('')
    setProb([0, 100])
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      const res = await api.exportTransactions(query)
      downloadBlob(
        res.data,
        filenameFromHeader(res.headers['content-disposition'], 'fraudguard_transactions.csv'),
      )
      const total = Number(res.headers['x-total-rows'] ?? 0)
      toast.success('Export ready', {
        description: `${fmtInt(total)} rows exported${data && total < data.total ? ` (limited to ${fmtInt(health.data?.limits.max_export_rows)})` : ''}.`,
      })
    } catch (e) {
      toast.error('Export failed', { description: errorMessage(e) })
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Search, filter and inspect every transaction. Dataset labels (ground truth) are shown separately from model predictions."
        actions={
          <>
            <DatasetSelect />
            <Button variant="outline" onClick={exportCsv} disabled={exporting || !data?.total}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1 sm:max-w-xs">
              <Search className="text-subtle-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transaction ID…"
                className="pl-9"
                aria-label="Search transaction ID"
              />
            </div>
            <FilterSelect
              label="Actual"
              value={actual}
              onChange={setActual}
              options={[
                { value: 'fraud', label: 'Fraud' },
                { value: 'legitimate', label: 'Legitimate' },
              ]}
            />
            {hasModel && (
              <>
                <FilterSelect
                  label="Predicted"
                  value={predicted}
                  onChange={setPredicted}
                  options={[
                    { value: 'fraud', label: 'Fraud' },
                    { value: 'legitimate', label: 'Legitimate' },
                  ]}
                />
                <FilterSelect
                  label="Risk"
                  value={risk}
                  onChange={setRisk}
                  options={[
                    { value: 'low', label: 'Low' },
                    { value: 'medium', label: 'Uncertain' },
                    { value: 'high', label: 'High' },
                  ]}
                />
              </>
            )}
            <FilterSelect
              label="Split"
              value={split as 'train'}
              onChange={(v) => setSplit(v)}
              options={[
                { value: 'train', label: 'Train' },
                { value: 'validation' as 'train', label: 'Validation' },
                { value: 'test' as 'train', label: 'Test' },
                { value: 'excluded_duplicate' as 'train', label: 'Duplicates' },
              ]}
            />
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm">
                  Amount & probability
                  {(amountMin || amountMax || prob[0] > 0 || prob[1] < 100) && (
                    <span className="bg-primary size-1.5 rounded-full" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 space-y-5">
                <div className="space-y-2">
                  <Label>Amount range</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      inputMode="decimal"
                      placeholder="Min"
                      value={amountMin}
                      onChange={(e) => setAmountMin(e.target.value)}
                      aria-label="Minimum amount"
                    />
                    <span className="text-subtle-foreground">–</span>
                    <Input
                      inputMode="decimal"
                      placeholder="Max"
                      value={amountMax}
                      onChange={(e) => setAmountMax(e.target.value)}
                      aria-label="Maximum amount"
                    />
                  </div>
                </div>
                <div className={hasModel ? 'space-y-3' : 'pointer-events-none space-y-3 opacity-50'}>
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1.5">
                      Fraud probability{' '}
                      <InfoTip>Model probability, available only when a model is loaded.</InfoTip>
                    </Label>
                    <span className="tabular text-xs">
                      {prob[0]}% – {prob[1]}%
                    </span>
                  </div>
                  <Slider
                    value={prob}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={(v) => setProb([v[0], v[1]] as [number, number])}
                    disabled={!hasModel}
                  />
                </div>
              </PopoverContent>
            </Popover>
            <div className="ml-auto flex items-center gap-2">
              {filtersActive && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <FilterX /> Clear
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Columns3 /> Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
                  {table
                    .getAllLeafColumns()
                    .filter((c) => c.getCanHide())
                    .map((c) => (
                      <DropdownMenuCheckboxItem
                        key={c.id}
                        checked={c.getIsVisible()}
                        onCheckedChange={(v) => c.toggleVisibility(!!v)}
                        onSelect={(e) => e.preventDefault()}
                      >
                        {COLUMN_LABELS[c.id] ?? c.id}
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading ? (
          <TableSkeleton rows={10} />
        ) : (
          <div className={isFetching ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id} className="hover:bg-transparent">
                    {hg.headers.map((h) => {
                      const sortable = h.column.getCanSort()
                      const dir = h.column.getIsSorted()
                      const align = (h.column.columnDef.meta as { align?: string } | undefined)?.align
                      return (
                        <TableHead
                          key={h.id}
                          className={
                            align === 'right' ? 'text-right first:pl-5 last:pr-5' : 'first:pl-5 last:pr-5'
                          }
                          aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                        >
                          {sortable ? (
                            <button
                              type="button"
                              onClick={h.column.getToggleSortingHandler()}
                              className="hover:text-foreground inline-flex items-center gap-1 uppercase transition-colors"
                            >
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {dir === 'asc' ? (
                                <ArrowUp className="size-3" />
                              ) : dir === 'desc' ? (
                                <ArrowDown className="size-3" />
                              ) : (
                                <ArrowUpDown className="size-3 opacity-50" />
                              )}
                            </button>
                          ) : (
                            flexRender(h.column.columnDef.header, h.getContext())
                          )}
                        </TableHead>
                      )
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={(e) => !(e.target as HTMLElement).closest('button') && openTx(row.original.id)}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const align = (cell.column.columnDef.meta as { align?: string } | undefined)?.align
                      return (
                        <TableCell
                          key={cell.id}
                          className={
                            align === 'right' ? 'text-right first:pl-5 last:pr-5' : 'first:pl-5 last:pr-5'
                          }
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {data?.items.length === 0 && (
              <EmptyState
                icon={FilterX}
                title="No transactions match these filters"
                action={
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            )}
          </div>
        )}

        <div className="flex flex-col items-center justify-between gap-3 border-t px-5 py-3 text-xs sm:flex-row">
          <span className="text-muted-foreground">
            {data
              ? `${fmtInt(data.total)} transactions · page ${fmtInt(data.page)} of ${fmtInt(data.pages)}`
              : '—'}
          </span>
          <div className="flex items-center gap-2">
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
              <SelectTrigger size="sm" aria-label="Rows per page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[10, 25, 50, 100].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} / page
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => setPage(1)} disabled={page <= 1}>
              First
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={!data || page >= data.pages}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <TransactionDrawer id={selected} onClose={() => openTx(null)} />
    </>
  )
}
