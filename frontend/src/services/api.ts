import axios, { AxiosError } from 'axios'

import type {
  AnalyticsResponse,
  ApiErrorBody,
  AppEvent,
  BatchPredictionResponse,
  DashboardSummary,
  DatasetInfoResponse,
  DatasetName,
  Explanation,
  ExplainabilityBundle,
  Health,
  MetricsBundle,
  ModelResult,
  ModelsResponse,
  Page,
  PredictionHistoryItem,
  PredictionResponse,
  ReportDetail,
  ReportItem,
  ReportType,
  SampleTransaction,
  TimeRange,
  TransactionDetail,
  TransactionFeatures,
  TransactionQuery,
  TransactionSummary,
} from '@/types/api'

/** Base URL of the API. Empty string = same origin (Vite dev proxy / nginx in Docker). */
export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export const http = axios.create({ baseURL: `${API_BASE_URL}/api/v1`, timeout: 60_000 })

export class ApiError extends Error {
  status: number | null
  code: string
  details: unknown

  constructor(message: string, status: number | null, code: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

http.interceptors.response.use(
  (r) => r,
  (err: AxiosError<ApiErrorBody>) => {
    if (err.response) {
      const body = err.response.data
      const e = body?.error
      return Promise.reject(
        new ApiError(
          e?.message ?? `Request failed (${err.response.status})`,
          err.response.status,
          e?.code ?? 'http_error',
          e?.details,
        ),
      )
    }
    if (err.code === 'ECONNABORTED') {
      return Promise.reject(new ApiError('The request timed out', null, 'timeout'))
    }
    return Promise.reject(
      new ApiError('Cannot reach the FraudGuard API. Is the backend running?', null, 'network_error'),
    )
  },
)

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Something went wrong'
}

function clean<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all'),
  ) as Partial<T>
}

export const api = {
  health: () => http.get<Health>('/health').then((r) => r.data),
  datasetInfo: () => http.get<DatasetInfoResponse>('/dataset/info').then((r) => r.data),
  dashboard: (dataset: DatasetName | undefined, time_range: TimeRange) =>
    http
      .get<DashboardSummary>('/dashboard/summary', { params: clean({ dataset, time_range }) })
      .then((r) => r.data),
  analytics: (params: {
    dataset?: DatasetName
    split?: string
    time_range?: TimeRange
    amount_min?: number
    amount_max?: number
  }) => http.get<AnalyticsResponse>('/analytics', { params: clean(params) }).then((r) => r.data),
  transactions: (q: TransactionQuery) =>
    http.get<Page<TransactionSummary>>('/transactions', { params: clean(q) }).then((r) => r.data),
  transaction: (id: string) =>
    http.get<TransactionDetail>(`/transactions/${encodeURIComponent(id)}`).then((r) => r.data),
  exportTransactions: (q: TransactionQuery) =>
    http.get<Blob>('/transactions/export', {
      params: clean({ ...q, page: undefined, page_size: undefined }),
      responseType: 'blob',
    }),
  sample: (dataset: DatasetName | undefined, label: 'fraud' | 'legitimate' | 'any') =>
    http
      .get<SampleTransaction>('/samples/transaction', {
        params: clean({ dataset, label, seed: Math.floor(Math.random() * 1e9) }),
      })
      .then((r) => r.data),
  templateCsv: () => http.get<Blob>('/samples/template.csv', { params: { rows: 25 }, responseType: 'blob' }),
  predict: (features: TransactionFeatures) =>
    http.post<PredictionResponse>('/predict', features, { params: { explain: true } }).then((r) => r.data),
  predictBatch: (file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData()
    form.append('file', file)
    return http
      .post<BatchPredictionResponse>('/predict/batch', form, {
        timeout: 180_000,
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      })
      .then((r) => r.data)
  },
  explain: (features: TransactionFeatures) =>
    http.post<Explanation>('/explain', features).then((r) => r.data),
  models: () => http.get<ModelsResponse>('/models').then((r) => r.data),
  metrics: () => http.get<MetricsBundle>('/models/metrics').then((r) => r.data),
  explainability: () => http.get<ExplainabilityBundle>('/models/explainability').then((r) => r.data),
  model: (id: string) => http.get<ModelResult>(`/models/${encodeURIComponent(id)}`).then((r) => r.data),
  history: (page: number, page_size: number, source?: string) =>
    http
      .get<Page<PredictionHistoryItem>>('/predictions/history', {
        params: clean({ page, page_size, source }),
      })
      .then((r) => r.data),
  clearHistory: () => http.delete<{ message: string }>('/predictions/history').then((r) => r.data),
  events: () => http.get<AppEvent[]>('/events', { params: { limit: 30 } }).then((r) => r.data),
  reports: () => http.get<ReportItem[]>('/reports').then((r) => r.data),
  report: (id: string) => http.get<ReportDetail>(`/reports/${id}`).then((r) => r.data),
  generateReport: (report_type: ReportType, dataset?: DatasetName) =>
    http.post<ReportDetail>('/reports/generate', { report_type, dataset }).then((r) => r.data),
  reportFile: (id: string, kind: 'pdf' | 'csv') =>
    http.get<Blob>(`/reports/${id}/${kind}`, { responseType: 'blob' }),
}
