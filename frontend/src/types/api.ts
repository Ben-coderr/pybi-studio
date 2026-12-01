/**
 * Shared TypeScript contracts matching the PyBI Studio 3.0 FastAPI backend.
 */

export type PageId =
  | "home"
  | "data"
  | "quality"
  | "prepare"
  | "visualize"
  | "dashboard"
  | "insights"
  | "ml"
  | "settings";

export interface SystemStatus {
  has_data: boolean;
  dataset_name: string;
  rows: number;
  cols: number;
  use_cleaned: boolean;
  recipe_steps: number;
  kpis_count: number;
  charts_count: number;
  ml_trained: boolean;
}

export interface AppSettings {
  mode: "light" | "midnight" | "slate" | "black";
  accent: string;
  brandName: string;
  brandTagline: string;
  previewRows: number;
  decimals: number;
  defaultSeed: number;
  defaultTestSplit: number;
}

export interface DatasetMetadata {
  loaded: boolean;
  dataset_name?: string;
  use_cleaned?: boolean;
  original_rows?: number;
  working_rows?: number;
  format?: string;
  encoding?: string;
  separator?: string;
  decimal?: string;
  sheet?: string;
  sheets?: string[];
  sqlite_table?: string;
  tables?: string[];
  type_failures?: Record<string, number>;
}

export interface PreviewResponse {
  rows: Record<string, any>[];
  columns: string[];
  total_rows: number;
  filtered_rows: number;
  total_cols: number;
  page: number;
  page_size?: number;
  total_pages: number;
}

export interface SchemaColumn {
  name: string;
  sem_type: string;
  dtype?: string;
  n_unique: number;
  n_missing: number;
  pct_missing: number;
  sample_values: string[];
}

export interface ColumnProfileCard {
  name: string;
  sem_type: string;
  missing: number;
  pct_missing: number;
  unique: number;
  stats: Record<string, any>;
  top_values: Array<{ value: string; count: number; pct: number }>;
}

export interface CorrelationData {
  columns: string[];
  matrix: number[][];
  strong_pairs: Array<{ col1: string; col2: string; r: number }>;
}

export interface ProfilesAndCorrelationResponse {
  total_rows: number;
  total_cols: number;
  profiles: ColumnProfileCard[];
  correlation: CorrelationData;
}

export interface ColumnInspection {
  name: string;
  sem_type: string;
  dtype: string;
  count: number;
  missing: number;
  pct_missing: number;
  unique: number;
  pct_unique: number;
  stats: Record<string, any>;
  distribution: {
    labels: string[];
    counts: number[];
    kind: string;
  };
  top_values: Array<{ value: string; count: number; pct: number }>;
}

export interface QualitySuggestion {
  id: string;
  column: string | null;
  issue_type: string;
  title: string;
  message: string;
  title_key: string;
  message_key: string;
  kwargs: Record<string, any>;
  severity: string;
  action_type: string;
  action_params: {
    op: string;
    params?: Record<string, any>;
    description?: string;
    [key: string]: any;
  };
}

export interface QualityReport {
  health_score: number;
  completeness_score: number;
  uniqueness_score: number;
  validity_score: number;
  consistency_score: number;
  total_rows: number;
  total_cols: number;
  total_cells: number;
  total_missing: number;
  pct_missing: number;
  duplicate_rows: number;
  pct_duplicates: number;
  columns_with_missing: Array<{ column: string; count: number; pct: number }>;
  suggestions: QualitySuggestion[];
  column_details: Array<{
    name: string;
    sem_type: string;
    missing: number;
    pct_missing: number;
    outliers: number;
    pct_outliers: number;
    unique: number;
    is_constant?: boolean;
    stats: Record<string, string>;
  }>;
}

export interface RecipeStep {
  id: string;
  op: string;
  params: Record<string, any>;
  description: string;
  enabled: boolean;
}

export interface RecipeTimeline {
  steps: RecipeStep[];
  original_rows: number;
  prepared_rows: number;
  original_cols: number;
  prepared_cols: number;
  use_cleaned: boolean;
}

export interface ChartCatalogItem {
  id: string;
  name: string;
  category: string;
  name_fr?: string;
  category_fr?: string;
  guide_fr?: string;
  importance_fr?: string;
  dataNeeded: string;
  keywords: string;
  guide: string;
  importance: string;
}

export interface ChartRecommendation {
  chart_type: string;
  title: string;
  score: number;
  reason: string;
  spec: Record<string, any>;
  plotly_json: any;
}

export interface BuiltChartResponse {
  plotly_json: any;
  spec: Record<string, any>;
  table_data: Record<string, any>[];
}

export interface NLQResult {
  success: boolean;
  spec?: Record<string, any>;
  explanation?: string;
  provider?: string;
  plotly_json?: any;
  table_data?: Record<string, any>[];
  error?: string;
}

export interface DashboardKPI {
  spec: {
    title: string;
    column: string;
    agg: string;
    format_str: string;
    prefix: string;
    suffix: string;
  };
  title: string;
  value: number | null;
  formatted: string;
  agg: string;
}

export interface DashboardChart {
  spec: Record<string, any>;
  plotly_json: any;
}

export interface DashboardData {
  name: string;
  total_rows: number;
  filtered_rows: number;
  kpis: DashboardKPI[];
  charts: DashboardChart[];
  filters: Array<{ column: string; filter_type: string; value: any }>;
  filter_options: Array<{ column: string; values: string[] }>;
}

export interface InsightItem {
  id: string;
  title: string;
  category: string;
  importance: number;
  description: string;
  spec: Record<string, any>;
  plotly_json: any;
}

export interface MLConfig {
  ready: boolean;
  columns: string[];
  numeric_columns: string[];
  datetime_columns: string[];
  default_target?: string;
  task_type?: string;
  recommended_features?: string[];
}

export interface MLModelGuideItem {
  id: string;
  aliases: string[];
  name: string;
  task: "regression" | "classification" | "clustering";
  badge: string;
  overview: string;
  importance: string;
  featureImportanceRole: string;
  bestFor: string;
  watchOut: string;
}

export interface MLTrainResult {
  success: boolean;
  task_type: string;
  model_name: string;
  target_col: string;
  features: string[];
  metrics: Record<string, number>;
  train_metrics: Record<string, number>;
  baseline_metrics: Record<string, number>;
  feature_importances: Record<string, number>;
  importance_summary: string;
  plain_language_takeaway: string;
  split_info: { train_size: number; test_size: number };
  classes?: string[];
  confusion_matrix?: number[][];
  actual_vs_predicted?: {
    actual: number[];
    predicted: number[];
  };
  test_samples?: Array<{ actual: any; predicted: any; error: any }>;
  verdict?: MLVerdict;
  importance_available?: boolean;
}

export type MLVerdictLevel = "useful" | "weak" | "not_useful";

export interface MLVerdict {
  level: MLVerdictLevel;
  message: string;
  score: number;
  baseline_score: number;
  improvement_pct: number;
  metric: "r2" | "f1_macro";
  test_rows: number;
}

export interface MLPredictResult {
  success: boolean;
  prediction: any;
  target: string;
  missing_features?: string[];
  invalid_features?: string[];
  filled_ratio?: number;
}

export interface MLCompareResult {
  task_type: string;
  models: Array<Record<string, any>>;
  ranked_by?: "r2" | "f1_macro";
}

export interface MLClusterResult {
  k: number;
  inertia: number;
  explained_variance: number[];
  cluster_sizes: number[];
  cluster_profiles: Array<{ cluster: number; size: number; means: Record<string, number> }>;
  projected_points: Array<{ x: number; y: number; cluster: number }>;
  elbow: Array<{ k: number; inertia: number }>;
}
