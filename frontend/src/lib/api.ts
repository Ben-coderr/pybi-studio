/**
 * PyBI Studio 3.0 — Strongly Typed FastAPI Client
 */
import type {
  AppSettings,
  BuiltChartResponse,
  ChartCatalogItem,
  ChartRecommendation,
  ColumnInspection,
  DashboardData,
  DatasetMetadata,
  InsightItem,
  MLClusterResult,
  MLCompareResult,
  MLConfig,
  MLModelGuideItem,
  MLTrainResult,
  NLQResult,
  PreviewResponse,
  ProfilesAndCorrelationResponse,
  QualityReport,
  RecipeTimeline,
  SchemaColumn,
  SystemStatus,
} from "@/types/api";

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
  // System & Settings
  getStatus: () => request<SystemStatus>("/status"),
  resetSession: () => request<{ success: boolean }>("/reset", { method: "POST" }),
  getSettings: () => request<AppSettings>("/settings"),
  saveSettings: (settings: AppSettings) =>
    request<{ success: boolean; settings: AppSettings }>("/settings", {
      method: "POST",
      body: JSON.stringify(settings),
    }),

  // Data Ingestion & Explorer
  loadSample: (sampleName: string) =>
    request<any>(`/data/sample/${encodeURIComponent(sampleName)}`, { method: "POST" }),

  uploadDataset: async (file: File, options?: { sheet?: string; table?: string }) => {
    const formData = new FormData();
    formData.append("file", file);
    const params = new URLSearchParams();
    if (options?.sheet) params.set("sheet", options.sheet);
    if (options?.table) params.set("table", options.table);
    const qs = params.toString() ? `?${params.toString()}` : "";

    const res = await fetch(`${API_BASE}/data/upload${qs}`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Upload failed" }));
      throw new Error(err.detail || "Upload failed");
    }
    return res.json();
  },

  switchSource: (payload: { sheet?: string; table?: string }) =>
    request<any>("/data/switch-source", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  runSqliteQuery: (query: string, applyAsDataset = false) =>
    request<{ success: boolean; columns: string[]; rows: Record<string, any>[]; total_rows: number; applied: boolean }>(
      "/data/sqlite/query",
      {
        method: "POST",
        body: JSON.stringify({ query, apply_as_dataset: applyAsDataset }),
      }
    ),

  toggleCleaned: (useCleaned: boolean) =>
    request<{ success: boolean; use_cleaned: boolean; rows: number; cols: number }>("/data/toggle-cleaned", {
      method: "POST",
      body: JSON.stringify({ use_cleaned: useCleaned }),
    }),

  getMetadata: () => request<DatasetMetadata>("/data/metadata"),

  getPreview: (opts: { page?: number; page_size?: number; search?: string; sort_by?: string | null; sort_asc?: boolean } = {}) => {
    const params = new URLSearchParams();
    if (opts.page) params.set("page", String(opts.page));
    if (opts.page_size) params.set("page_size", String(opts.page_size));
    if (opts.search) params.set("search", opts.search);
    if (opts.sort_by) params.set("sort_by", opts.sort_by);
    if (opts.sort_asc !== undefined) params.set("sort_asc", String(opts.sort_asc));
    return request<PreviewResponse>(`/data/preview?${params.toString()}`);
  },

  getSchema: () => request<SchemaColumn[]>("/data/schema"),

  overrideType: (column: string, targetType: string) =>
    request<{ success: boolean }>("/data/schema/override", {
      method: "POST",
      body: JSON.stringify({ column, target_type: targetType }),
    }),

  resetTypes: () => request<{ success: boolean }>("/data/schema/reset", { method: "POST" }),

  getProfiles: () => request<ProfilesAndCorrelationResponse>("/data/profiles"),

  inspectColumn: (column: string) =>
    request<ColumnInspection>(`/data/inspect/${encodeURIComponent(column)}`),

  getExportUrl: (format: string) => `${API_BASE}/data/export?format=${encodeURIComponent(format)}`,

  // Quality
  getQuality: () => request<QualityReport>("/quality"),

  // Recipe
  getRecipe: () => request<RecipeTimeline>("/recipe"),
  addStep: (op: string, params: Record<string, any>, description = "") =>
    request<{ success: boolean; step: any; rows: number }>("/recipe/step", {
      method: "POST",
      body: JSON.stringify({ op, params, description }),
    }),
  removeStep: (stepId: string) => request<{ success: boolean }>(`/recipe/step/${stepId}`, { method: "DELETE" }),
  toggleStep: (stepId: string, enabled: boolean) =>
    request<{ success: boolean }>(`/recipe/step/${stepId}/toggle?enabled=${enabled}`, { method: "PATCH" }),
  moveStep: (stepId: string, direction: number) =>
    request<{ success: boolean }>(`/recipe/step/${stepId}/move?direction=${direction}`, { method: "POST" }),
  undoStep: () => request<{ success: boolean }>("/recipe/undo", { method: "POST" }),
  clearRecipe: () => request<{ success: boolean }>("/recipe/clear", { method: "DELETE" }),
  exportRecipe: () => request<{ json: string }>("/recipe/export"),
  importRecipe: (recipeJson: string) =>
    request<{ success: boolean; steps_count: number }>("/recipe/import", {
      method: "POST",
      body: JSON.stringify({ recipe_json: recipeJson }),
    }),

  // Charts & NLQ
  getChartCatalog: () => request<ChartCatalogItem[]>("/charts/catalog"),
  getChartDefaults: () =>
    request<{ x: string | null; y: string | null; aggregation: string; chart_type: string }>("/charts/defaults"),
  recommendCharts: (columns: string[]) =>
    request<ChartRecommendation[]>("/charts/recommend", {
      method: "POST",
      body: JSON.stringify({ columns }),
    }),
  buildChart: (spec: Record<string, any>) =>
    request<BuiltChartResponse>("/charts/build", {
      method: "POST",
      body: JSON.stringify(spec),
    }),
  runNLQ: (query: string) =>
    request<NLQResult>("/charts/nlq", {
      method: "POST",
      body: JSON.stringify({ query }),
    }),

  // Dashboard
  getDashboard: () => request<DashboardData>("/dashboard"),
  addKPI: (kpi: { title: string; column: string; agg?: string; format_str?: string; prefix?: string; suffix?: string }) =>
    request<{ success: boolean; kpis_count: number }>("/dashboard/kpi", {
      method: "POST",
      body: JSON.stringify(kpi),
    }),
  removeKPI: (idx: number) => request<{ success: boolean }>(`/dashboard/kpi/${idx}`, { method: "DELETE" }),
  pinChart: (chartSpec: Record<string, any>) =>
    request<{ success: boolean; charts_count: number }>("/dashboard/chart/pin", {
      method: "POST",
      body: JSON.stringify(chartSpec),
    }),
  unpinChart: (idx: number) => request<{ success: boolean }>(`/dashboard/chart/${idx}`, { method: "DELETE" }),
  moveDashboardChart: (idx: number, direction: number) =>
    request<{ success: boolean }>(`/dashboard/chart/${idx}/move?direction=${direction}`, { method: "POST" }),
  duplicateDashboardChart: (idx: number) =>
    request<{ success: boolean; charts_count: number }>(`/dashboard/chart/${idx}/duplicate`, { method: "POST" }),
  renameDashboardChart: (idx: number, title: string) =>
    request<{ success: boolean }>(`/dashboard/chart/${idx}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),
  generateStarterDashboard: () =>
    request<{ success: boolean; kpis_count: number; charts_count: number }>("/dashboard/starter", {
      method: "POST",
    }),
  updateFilters: (filters: Array<{ column: string; filter_type: string; value: any }>) =>
    request<{ success: boolean; active_filters: number }>("/dashboard/filters", {
      method: "POST",
      body: JSON.stringify(filters),
    }),
  clearDashboard: () => request<{ success: boolean }>("/dashboard/clear", { method: "DELETE" }),
  importDashboardJson: (payload: Record<string, any>) =>
    request<{ success: boolean; name: string; kpis_count: number; charts_count: number; recipe_steps: number }>(
      "/dashboard/import/json",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  // Insights
  getInsights: () => request<InsightItem[]>("/insights"),

  // Machine Learning
  getMLGuide: () => request<MLModelGuideItem[]>("/ml/guide"),
  getMLConfig: () => request<MLConfig>("/ml/config"),
  detectMLTask: (targetCol: string) =>
    request<{ target: string; task_type: string; recommended_features: string[] }>(
      `/ml/detect-task?target_col=${encodeURIComponent(targetCol)}`,
      { method: "POST" }
    ),
  trainML: (payload: {
    target_col: string;
    features: string[];
    model_name: string;
    test_size?: number;
    random_state?: number;
    chronological?: boolean;
    time_column?: string | null;
  }) =>
    request<MLTrainResult>("/ml/train", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  compareML: (payload: {
    target_col: string;
    features: string[];
    task_type?: string;
    test_size?: number;
    random_state?: number;
  }) =>
    request<MLCompareResult>("/ml/compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clusterML: (payload: { features: string[]; k: number; random_state?: number }) =>
    request<MLClusterResult>("/ml/cluster", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  predictML: (inputs: Record<string, any>) =>
    request<{ success: boolean; prediction: any; target: string }>("/ml/predict", {
      method: "POST",
      body: JSON.stringify({ inputs }),
    }),
  predictBatchML: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE}/ml/predict-batch`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Batch prediction failed" }));
      throw new Error(err.detail || "Batch prediction failed");
    }
    return res.blob();
  },
};
