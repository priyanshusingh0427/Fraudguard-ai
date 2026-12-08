// Types mirroring the FastAPI Pydantic schemas (backend/app/schemas) and ml/ artifacts.

export type DatasetName = 'kaggle' | 'synthetic'
export type RiskCategory = 'low' | 'medium' | 'high'
export type PredictedLabel = 'fraud' | 'legitimate'
export type SplitName = 'train' | 'validation' | 'test' | 'excluded_duplicate' | 'unknown'
export type TimeRange = 'all' | 'day1' | 'day2' | 'first12h' | 'last12h'

export const FEATURES = ['Time', ...Array.from({ length: 28 }, (_, i) => `V${i + 1}`), 'Amount'] as const
export type FeatureName = (typeof FEATURES)[number]
export type TransactionFeatures = Record<FeatureName, number>

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown }
}

export interface Health {
  status: 'ok' | 'degraded'
  app_name: string
  version: string
  environment: string
  uptime_seconds: number
  database: 'ok' | 'error'
  model_loaded: boolean
  model_version: string | null
  is_demo_model: boolean | null
  model_error: string | null
  datasets: DatasetName[]
  default_dataset: DatasetName
  github_repo_url: string | null
  limits: { max_upload_mb: number; max_batch_rows: number; max_export_rows: number }
}

export interface ConfusionMatrix {
  tn: number
  fp: number
  fn: number
  tp: number
}

export interface SplitMetrics {
  accuracy: number
  precision: number
  recall: number
  f1: number
  roc_auc: number
  average_precision: number
  false_positive_rate: number
  false_negative_rate: number
  confusion_matrix: ConfusionMatrix
  threshold: number
  support: { legitimate: number; fraud: number }
  brier_score: number | null
}

export interface CurvePoint {
  x: number
  y: number
  threshold?: number
}

export interface CalibrationPoint {
  mean_predicted: number
  fraction_positive: number
}

export interface Latency {
  single_median_ms: number
  single_p95_ms: number
  batch_rows: number
  batch_ms: number
  batch_rows_per_second: number
}

export interface ThresholdSelection {
  threshold: number
  objective: string
  validation_score: number
  validation_precision: number
  validation_recall: number
}

export interface ModelResult {
  id: string
  model: string
  imbalance: string
  display_name: string
  probabilistic: boolean
  is_best: boolean
  cv_average_precision_mean: number | null
  cv_average_precision_std: number | null
  best_params: Record<string, unknown>
  tuning_seconds: number
  training_seconds: number
  validation: SplitMetrics
  threshold_selection: ThresholdSelection
  test: SplitMetrics
  curves: { roc: CurvePoint[]; pr: CurvePoint[]; calibration: CalibrationPoint[] | null }
  latency: Latency
  notes?: string
}

export interface DatasetSplits {
  train: { rows: number; fraud: number; legitimate: number }
  validation: { rows: number; fraud: number; legitimate: number }
  test: { rows: number; fraud: number; legitimate: number }
}

export interface MetricsBundle {
  version: string
  demo: boolean
  generated_at: string
  selection_metric: string
  dataset: {
    name: string
    source: string
    sha256: string
    rows: number
    fraud: number
    fraud_rate: number
    duplicates_dropped: number
    splits: DatasetSplits
  }
  best_model_id: string
  models: ModelResult[]
  deployed: {
    model_id: string
    display_name: string
    calibration: { method: string; validation_brier: Record<string, number>; note: string }
    validation: SplitMetrics
    threshold_selection: ThresholdSelection
    test: SplitMetrics
    curves: ModelResult['curves']
    latency: Latency
  }
}

export interface ModelSummary {
  version: string
  model_id: string
  display_name: string
  model_type: string
  is_demo: boolean
  imbalance_strategy: string
  calibration: string
  threshold: number
  uncertain_threshold: number
  trained_at: string
  dataset: {
    name: string
    source: string
    rows: number
    fraud: number
    sha256: string
    duplicates_dropped: number
    splits: DatasetSplits
  }
  test_metrics: Omit<SplitMetrics, 'threshold' | 'support' | 'brier_score'>
  latency: Latency | null
  hyperparameters: Record<string, unknown>
  library_versions: Record<string, string> | null
  random_seed: number | null
  shap_output_space: string | null
  artifact_sha256: string | null
  mlflow_run_id: string | null
  risk_policy: Record<RiskCategory, string> | null
}

export interface RegistryEntry {
  version: string
  model_id: string
  display_name: string
  demo: boolean
  data_source: string
  trained_at: string
  test_average_precision: number
  registered_at: string
}

export interface ModelsResponse {
  loaded: ModelSummary | null
  registry: { active: string | null; versions: RegistryEntry[]; loaded: string | null }
  error: string | null
}

export interface ShapImportance {
  feature: string
  mean_abs_shap: number
  mean_shap: number
}

export interface BeeswarmPoint {
  shap: number
  value: number
  normalized: number
}

export interface ExplainabilityBundle {
  version: string
  demo: boolean
  global: {
    base_value: number
    output_space: string
    sample_size: number
    sample_split: string
    importance: ShapImportance[]
    beeswarm: { feature: string; points: BeeswarmPoint[] }[]
  }
  model_feature_importance: { feature: string; importance: number }[] | null
}

export interface TransactionPrediction {
  fraud_probability: number
  predicted_label: PredictedLabel
  risk_category: RiskCategory
}

export interface TransactionSummary {
  id: string
  row: number
  dataset: DatasetName
  time: number
  amount: number
  actual_class: number | null
  split: SplitName
  prediction: TransactionPrediction | null
}

export interface TransactionDetail extends TransactionSummary {
  features: TransactionFeatures
  model_version: string | null
  is_demo_model: boolean | null
  is_synthetic: boolean
}

export interface FeatureContribution {
  feature: string
  value: number
  contribution: number
  direction: 'increases_risk' | 'decreases_risk'
}

export interface Explanation {
  base_value: number
  output_space: string
  raw_score: number
  contributions: FeatureContribution[]
  note: string
}

export interface PredictionResponse {
  prediction_id: number | null
  created_at: string
  fraud_probability: number
  predicted_label: PredictedLabel
  risk_category: RiskCategory
  threshold: number
  uncertain_threshold: number
  model_version: string
  model_name: string
  is_demo_model: boolean
  processing_ms: number
  explanation: Explanation | null
  disclaimer: string
}

export interface BatchRowResult {
  row: number
  time: number
  amount: number
  fraud_probability: number
  predicted_label: PredictedLabel
  risk_category: RiskCategory
  actual_class: number | null
}

export interface DriftReport {
  available: boolean
  reason?: string | null
  rows?: number | null
  features: { feature: string; psi: number; status: 'stable' | 'moderate' | 'significant' }[]
  drifted_features: string[]
}

export interface BatchPredictionResponse {
  job_id: string
  filename: string
  created_at: string
  model_version: string
  is_demo_model: boolean
  threshold: number
  processing_ms: number
  summary: {
    rows: number
    predicted_fraud: number
    predicted_legitimate: number
    mean_probability: number
    risk_counts: Record<RiskCategory, number>
    labelled_rows: number
    actual_fraud: number | null
  }
  drift: DriftReport
  results: BatchRowResult[]
  disclaimer: string
}

export interface PredictionHistoryItem {
  id: number
  created_at: string
  source: 'single' | 'batch'
  batch_job_id: string | null
  time_seconds: number
  amount: number
  fraud_probability: number
  predicted_label: PredictedLabel
  risk_category: RiskCategory
  threshold: number
  model_version: string
  is_demo_model: boolean
  processing_ms: number
  top_factors: { feature: string; contribution: number }[] | null
}

export interface BoxStats {
  min: number
  q1: number
  median: number
  q3: number
  max: number
  whisker_low: number
  whisker_high: number
  mean: number
  std: number
  outliers: number
  count: number
}

export interface HourlyPoint {
  hour: number
  total: number
  fraud: number
  legitimate: number
  amount: number
  fraud_amount: number
}

export interface AmountBucket {
  bucket: string
  legitimate: number
  fraud: number
  fraud_rate: number
}

export interface ProbabilityBin {
  bin_start: number
  bin_end: number
  legitimate: number
  fraud: number
}

export interface RiskBucket {
  category: RiskCategory
  count: number
  actual_fraud: number
}

export interface DatasetInfo {
  name: DatasetName
  label: string
  is_synthetic: boolean
  file: string
  sha256: string
  rows: number
  fraud: number
  legitimate: number
  fraud_rate: number
  features: string[]
  time_span_hours: number
  amount: { min: number; max: number; mean: number; median: number }
  validation: {
    rows: number
    duplicate_rows: number
    missing_values: Record<string, number>
    errors: string[]
    warnings: string[]
    ok: boolean
  }
  scored_with_model: string | null
  split_counts: Record<string, number>
}

export interface DatasetInfoResponse {
  default: DatasetName
  datasets: DatasetInfo[]
  unavailable: Record<string, string>
  feature_descriptions: Record<string, string>
  download_instructions: string
}

export interface DashboardSummary {
  kpis: {
    total: number
    fraud: number
    legitimate: number
    fraud_rate: number
    total_amount: number
    fraud_amount: number
    time_span_hours: number
  }
  sparklines: { total: number[]; fraud: number[]; legitimate: number[]; fraud_rate: number[] }
  activity: HourlyPoint[]
  amount_distribution: AmountBucket[]
  probability_histogram: ProbabilityBin[] | null
  risk_distribution: RiskBucket[] | null
  recent_transactions: TransactionSummary[]
  dataset: DatasetInfo
  time_range: TimeRange
  model: ModelSummary | null
  recent_predictions: {
    id: number
    created_at: string
    source: string
    amount: number
    fraud_probability: number
    predicted_label: PredictedLabel
    risk_category: RiskCategory
    model_version: string
  }[]
}

export interface AnalyticsResponse {
  counts: { total: number; fraud: number; legitimate: number; fraud_rate: number }
  amount_distribution: AmountBucket[]
  amount_box: { legitimate: BoxStats | null; fraud: BoxStats | null }
  hourly_activity: HourlyPoint[]
  hour_of_day: { hour: number; total: number; fraud: number; fraud_rate: number }[]
  probability_histogram: ProbabilityBin[] | null
  risk_distribution: RiskBucket[] | null
  correlations: {
    with_target: { feature: string; correlation: number }[]
    matrix_features: string[]
    matrix: number[][]
    sample_rows: number
  } | null
  feature_comparison: { feature: string; legitimate: BoxStats | null; fraud: BoxStats | null }[]
  notes: string[]
  dataset: DatasetName
  is_synthetic: boolean
  filters: Record<string, unknown>
  has_predictions: boolean
  split_available: boolean
}

export interface AppEvent {
  id: number
  created_at: string
  level: 'info' | 'success' | 'warning' | 'error'
  category: string
  title: string
  message: string
}

export type ReportType = 'dataset_summary' | 'prediction_analysis' | 'model_evaluation'

export interface ReportSection {
  heading: string
  paragraphs?: string[]
  table?: { columns: string[]; rows: string[][] }
}

export interface ReportItem {
  id: string
  created_at: string
  report_type: ReportType
  title: string
  dataset: string
  model_version: string | null
}

export interface ReportDetail extends ReportItem {
  content: {
    title: string
    generated_at: string
    dataset: { name: string; label: string; sha256: string | null; is_synthetic: boolean | null }
    model: { version: string | null; name: string; is_demo: boolean | null }
    sections: ReportSection[]
    methodology: string[]
    limitations: string[]
  }
}

export interface SampleTransaction {
  dataset: DatasetName
  transaction_id: string
  is_synthetic: boolean
  actual_class: number
  features: TransactionFeatures
}

export interface TransactionQuery {
  dataset?: DatasetName
  page?: number
  page_size?: number
  search?: string
  actual?: PredictedLabel
  predicted?: PredictedLabel
  risk?: RiskCategory
  split?: string
  amount_min?: number
  amount_max?: number
  prob_min?: number
  prob_max?: number
  time_range?: TimeRange
  sort_by?: 'id' | 'time' | 'amount' | 'probability'
  sort_dir?: 'asc' | 'desc'
}
