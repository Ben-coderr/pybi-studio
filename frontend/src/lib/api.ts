/**
 * PyBI Studio — Backend API Client
 */

export interface SystemStatus {
  has_data: boolean;
  dataset_name: string;
  rows: number;
  cols: number;
  recipe_steps: number;
  kpis_count: number;
  charts_count: number;
}

export interface SchemaColumn {
  name: string;
  sem_type: string;
  n_unique: number;
  n_missing: number;
  pct_missing: number;
  sample_values: string[];
}

export interface QualitySuggestion {
  id: string;
  title: string;
  message: string;
  kwargs: Record<string, any>;
  severity: string;
  action_params: {
    op: string;
    params: Record<string, any>;
    description: string;
  };
}

export interface QualityReport {
  health_score: number;
  completeness_score: number;
  uniqueness_score: number;
  validity_score: number;
  consistency_score: number;
  duplicate_rows: number;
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
}

export interface ChartRecommendation {
  chart_type: string;
  title: string;
  score: number;
  reason: string;
  spec: Record<string, any>;
  plotly_json: any;
}

export interface NLQResult {
  success: boolean;
  spec?: Record<string, any>;
  explanation?: string;
  provider?: string;
  plotly_json?: any;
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
  kpis: DashboardKPI[];
  charts: DashboardChart[];
  filters: Array<{ column: string; filter_type: string; value: any }>;
}

export interface InsightItem {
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
  default_target: string;
  task_type: string;
  recommended_features: string[];
}

export interface MLTrainResult {
  success: boolean;
  task_type: string;
  metrics: Record<string, number>;
  baseline_metrics: Record<string, number>;
  feature_importances: Record<string, number>;
  importance_summary: string;
  plain_language_takeaway: string;
  classes?: string[];
  confusion_matrix?: number[][];
  actual_vs_predicted?: {
    actual: number[];
    predicted: number[];
  };
}

const API_BASE = "/api";

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });

  if (!res.ok) {
    let errorDetail: any = "API request failed";
    try {
      const errJson = await res.json();
      errorDetail = errJson.detail || errorDetail;
    } catch {
      errorDetail = await res.text();
    }

    let message = "API request failed";
    if (typeof errorDetail === "string") {
      message = errorDetail;
    } else if (Array.isArray(errorDetail)) {
      message = errorDetail.map((e: any) => e.msg || e.detail || JSON.stringify(e)).join(", ");
    } else if (typeof errorDetail === "object" && errorDetail !== null) {
      message = errorDetail.msg || errorDetail.message || JSON.stringify(errorDetail);
    } else {
      message = String(errorDetail);
    }

    throw new Error(message);
  }

  return res.json();
}

export const api = {
  // System Status
  getStatus: () => request<SystemStatus>("/status"),
  resetSession: () => request<{ success: boolean }>("/reset", { method: "POST" }),

  // Data Ingestion & Schema
  loadSample: (sampleName: string) =>
    request<{ success: boolean; dataset_name: string; rows: number; cols: number }>(
      `/data/sample/${sampleName}`,
      { method: "POST" }
    ),

  uploadDataset: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE}/data/upload`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Upload failed" }));
      throw new Error(err.detail || "Upload failed");
    }
    return res.json();
  },

  getPreview: (limit: number = 15) =>
    request<{ rows: Record<string, any>[]; columns: string[]; total_rows: number; total_cols: number }>(
      `/data/preview?limit=${limit}`
    ),

  getSchema: () => request<SchemaColumn[]>("/data/schema"),

  overrideType: (column: string, targetType: string) =>
    request<{ success: boolean }>("/data/schema/override", {
      method: "POST",
      body: JSON.stringify({ column, target_type: targetType }),
    }),

  // Quality Report
  getQuality: () => request<QualityReport>("/quality"),

  // Recipe Operations
  getRecipe: () => request<RecipeTimeline>("/recipe"),

  addStep: (op: string, params: Record<string, any>, description: string = "") =>
    request<{ success: boolean; step: RecipeStep; rows: number }>("/recipe/step", {
      method: "POST",
      body: JSON.stringify({ op, params, description }),
    }),

  removeStep: (stepId: string) =>
    request<{ success: boolean }>(`/recipe/step/${stepId}`, { method: "DELETE" }),

  toggleStep: (stepId: string, enabled: boolean) =>
    request<{ success: boolean }>(`/recipe/step/${stepId}/toggle?enabled=${enabled}`, {
      method: "PATCH",
    }),

  moveStep: (stepId: string, direction: number) =>
    request<{ success: boolean }>(`/recipe/step/${stepId}/move?direction=${direction}`, {
      method: "POST",
    }),

  undoStep: () => request<{ success: boolean }>("/recipe/undo", { method: "POST" }),

  clearRecipe: () => request<{ success: boolean }>("/recipe/clear", { method: "DELETE" }),

  exportRecipe: () => request<{ json: string }>("/recipe/export"),

  importRecipe: (recipeJson: string) =>
    request<{ success: boolean; steps_count: number }>("/recipe/import", {
      method: "POST",
      body: JSON.stringify(recipeJson),
    }),

  // Charts & Visualizations
  recommendCharts: (columns: string[]) =>
    request<ChartRecommendation[]>("/charts/recommend", {
      method: "POST",
      body: JSON.stringify({ columns }),
    }),

  buildChart: (spec: Record<string, any>) =>
    request<{ plotly_json: any; spec: Record<string, any> }>("/charts/build", {
      method: "POST",
      body: JSON.stringify(spec),
    }),

  runNLQ: (query: string) =>
    request<NLQResult>("/charts/nlq", {
      method: "POST",
      body: JSON.stringify({ query }),
    }),

  // Dashboard & KPIs
  getDashboard: () => request<DashboardData>("/dashboard"),

  addKPI: (kpi: { title: string; column: string; agg?: string; format_str?: string; prefix?: string; suffix?: string }) =>
    request<{ success: boolean; kpis_count: number }>("/dashboard/kpi", {
      method: "POST",
      body: JSON.stringify(kpi),
    }),

  removeKPI: (idx: number) =>
    request<{ success: boolean }>(`/dashboard/kpi/${idx}`, { method: "DELETE" }),

  pinChart: (chartSpec: Record<string, any>) =>
    request<{ success: boolean; charts_count: number }>("/dashboard/chart/pin", {
      method: "POST",
      body: JSON.stringify(chartSpec),
    }),

  unpinChart: (idx: number) =>
    request<{ success: boolean }>(`/dashboard/chart/${idx}`, { method: "DELETE" }),

  updateFilters: (filters: Array<{ column: string; filter_type: string; value: any }>) =>
    request<{ success: boolean; active_filters: number }>("/dashboard/filters", {
      method: "POST",
      body: JSON.stringify(filters),
    }),

  // Auto Insights
  getInsights: () => request<InsightItem[]>("/insights"),

  // Machine Learning
  getMLConfig: () => request<MLConfig>("/ml/config"),

  detectMLTask: (targetCol: string) =>
    request<{ target: string; task_type: string; recommended_features: string[] }>(
      `/ml/detect-task?target_col=${encodeURIComponent(targetCol)}`,
      { method: "POST" }
    ),

  trainML: (targetCol: string, features: string[], modelName: string) =>
    request<MLTrainResult>("/ml/train", {
      method: "POST",
      body: JSON.stringify({ target_col: targetCol, features, model_name: modelName }),
    }),

  predictML: (inputs: Record<string, any>) =>
    request<{ success: boolean; prediction: any; target: string }>("/ml/predict", {
      method: "POST",
      body: JSON.stringify({ inputs }),
    }),
};
