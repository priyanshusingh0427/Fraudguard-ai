import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { usePreferences } from '@/context/preferences'
import { api } from '@/services/api'
import type { DatasetName, ReportType, TimeRange, TransactionQuery } from '@/types/api'

export const queryKeys = {
  health: ['health'] as const,
  datasetInfo: ['dataset-info'] as const,
  dashboard: (d?: string, t?: string) => ['dashboard', d, t] as const,
  analytics: (p: object) => ['analytics', p] as const,
  transactions: (q: TransactionQuery) => ['transactions', q] as const,
  transaction: (id: string) => ['transaction', id] as const,
  models: ['models'] as const,
  metrics: ['metrics'] as const,
  explainability: ['explainability'] as const,
  history: (page: number, size: number, source?: string) => ['history', page, size, source] as const,
  events: ['events'] as const,
  reports: ['reports'] as const,
  report: (id: string) => ['report', id] as const,
}

export function useHealth() {
  return useQuery({ queryKey: queryKeys.health, queryFn: api.health, refetchInterval: 30_000, retry: 1 })
}

/** Dataset chosen by the user, falling back to the server default. */
export function useActiveDataset(): {
  dataset: DatasetName | undefined
  setDataset: (d: DatasetName) => void
} {
  const { prefs, setPref } = usePreferences()
  const health = useHealth()
  const available = health.data?.datasets ?? []
  const chosen =
    prefs.dataset && available.includes(prefs.dataset) ? prefs.dataset : health.data?.default_dataset
  return { dataset: chosen, setDataset: (d) => setPref('dataset', d) }
}

export function useDatasetInfo() {
  return useQuery({ queryKey: queryKeys.datasetInfo, queryFn: api.datasetInfo, staleTime: 5 * 60_000 })
}

export function useDashboard(dataset: DatasetName | undefined, timeRange: TimeRange) {
  return useQuery({
    queryKey: queryKeys.dashboard(dataset, timeRange),
    queryFn: () => api.dashboard(dataset, timeRange),
    enabled: !!dataset,
    placeholderData: keepPreviousData,
  })
}

export function useAnalytics(params: Parameters<typeof api.analytics>[0]) {
  return useQuery({
    queryKey: queryKeys.analytics(params),
    queryFn: () => api.analytics(params),
    enabled: !!params.dataset,
    placeholderData: keepPreviousData,
  })
}

export function useTransactions(q: TransactionQuery) {
  return useQuery({
    queryKey: queryKeys.transactions(q),
    queryFn: () => api.transactions(q),
    enabled: !!q.dataset,
    placeholderData: keepPreviousData,
  })
}

export function useTransaction(id: string | null) {
  return useQuery({
    queryKey: queryKeys.transaction(id ?? ''),
    queryFn: () => api.transaction(id as string),
    enabled: !!id,
  })
}

export function useModels() {
  return useQuery({ queryKey: queryKeys.models, queryFn: api.models, staleTime: 60_000 })
}

export function useMetrics() {
  return useQuery({ queryKey: queryKeys.metrics, queryFn: api.metrics, staleTime: 5 * 60_000, retry: false })
}

export function useExplainability() {
  return useQuery({
    queryKey: queryKeys.explainability,
    queryFn: api.explainability,
    staleTime: 5 * 60_000,
    retry: false,
  })
}

export function useHistory(page: number, size: number, source?: string) {
  return useQuery({
    queryKey: queryKeys.history(page, size, source),
    queryFn: () => api.history(page, size, source),
    placeholderData: keepPreviousData,
  })
}

export function useEvents() {
  return useQuery({ queryKey: queryKeys.events, queryFn: api.events, refetchInterval: 20_000 })
}

export function useReports() {
  return useQuery({ queryKey: queryKeys.reports, queryFn: api.reports })
}

export function useReport(id: string | null) {
  return useQuery({
    queryKey: queryKeys.report(id ?? ''),
    queryFn: () => api.report(id as string),
    enabled: !!id,
  })
}

export function useGenerateReport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ type, dataset }: { type: ReportType; dataset?: DatasetName }) =>
      api.generateReport(type, dataset),
    onSuccess: (rep) => {
      qc.invalidateQueries({ queryKey: queryKeys.reports })
      qc.invalidateQueries({ queryKey: queryKeys.events })
      qc.setQueryData(queryKeys.report(rep.id), rep)
    },
  })
}

export function useInvalidateAfterPrediction() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['history'] })
    qc.invalidateQueries({ queryKey: queryKeys.events })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}
