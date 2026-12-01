import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BrainCircuit,
  Play,
  Trophy,
  ScatterChart,
  BookOpen,
  Upload,
  Search,
  Loader2,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import type {
  MLClusterResult,
  MLCompareResult,
  MLConfig,
  MLModelGuideItem,
  MLPredictResult,
  MLTrainResult,
  MLVerdict,
  PageId,
  SchemaColumn,
  SystemStatus,
} from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";

interface MLPageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

const REG_MODELS = [
  { id: "random_forest", label: "Random Forest Regressor" },
  { id: "gradient_boosting", label: "Gradient Boosting Regressor" },
  { id: "linear_regression", label: "Linear Regression" },
  { id: "ridge", label: "Ridge Regression (L2)" },
  { id: "svr", label: "Support Vector Regressor (SVR)" },
  { id: "decision_tree", label: "Decision Tree Regressor" },
];

const fill = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

function VerdictBanner({ verdict, taskType, t }: { verdict: MLVerdict; taskType: string; t: (typeof translations)["en"] }) {
  const isReg = taskType === "regression";
  const cfg = {
    useful: {
      variant: "success" as const,
      Icon: CheckCircle2,
      title: t.ml.verdictUsefulTitle,
      body: isReg ? t.ml.verdictRegUseful : t.ml.verdictClfUseful,
    },
    weak: {
      variant: "warning" as const,
      Icon: AlertTriangle,
      title: t.ml.verdictWeakTitle,
      body: isReg ? t.ml.verdictRegWeak : t.ml.verdictClfWeak,
    },
    not_useful: {
      variant: "destructive" as const,
      Icon: XCircle,
      title: t.ml.verdictNotUsefulTitle,
      body: isReg ? t.ml.verdictRegNotUseful : t.ml.verdictClfNotUseful,
    },
  }[verdict.level] ?? {
    variant: "warning" as const,
    Icon: AlertTriangle,
    title: t.ml.verdictWeakTitle,
    body: verdict.message,
  };
  const { Icon } = cfg;
  return (
    <Alert variant={cfg.variant} className="border-2" data-testid="ml-verdict" data-level={verdict.level}>
      <Icon className="h-5 w-5" />
      <AlertTitle className="text-sm font-bold">
        {t.ml.verdictTitle}: {cfg.title}
      </AlertTitle>
      <AlertDescription className="space-y-1 text-[13px] leading-relaxed">
        <p>{cfg.body}</p>
        {verdict.test_rows < 20 && <p>{fill(t.ml.verdictSmallTest, { n: verdict.test_rows })}</p>}
        <p className="font-mono text-[11px] opacity-80">
          {fill(t.ml.verdictScoreLine, {
            metric: verdict.metric === "r2" ? "R²" : "F1 macro",
            score: verdict.score,
            base: verdict.baseline_score,
          })}
        </p>
      </AlertDescription>
    </Alert>
  );
}

const CLF_MODELS = [
  { id: "random_forest", label: "Random Forest Classifier" },
  { id: "gradient_boosting", label: "Gradient Boosting Classifier" },
  { id: "logistic_regression", label: "Logistic Regression" },
  { id: "svc", label: "Support Vector Classifier (SVC)" },
  { id: "naive_bayes", label: "Gaussian Naive Bayes" },
  { id: "decision_tree", label: "Decision Tree Classifier" },
];

export function MLPage({ status, lang, onRefreshStatus, onNavigate }: MLPageProps) {
  const t = translations[lang];
  const { settings, accentHex, notify } = useTheme();

  const [activeTab, setActiveTab] = useState("train");
  const [config, setConfig] = useState<MLConfig | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [guide, setGuide] = useState<MLModelGuideItem[]>([]);

  // Train state
  const [targetCol, setTargetCol] = useState("");
  const [taskType, setTaskType] = useState<"regression" | "classification">("regression");
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [modelName, setModelName] = useState("random_forest");
  const [testSplitPct, setTestSplitPct] = useState(settings.defaultTestSplit || 20);
  const [seed, setSeed] = useState(settings.defaultSeed || 42);
  const [chronological, setChronological] = useState(false);
  const [timeCol, setTimeCol] = useState("");
  const [training, setTraining] = useState(false);
  const [trainRes, setTrainRes] = useState<MLTrainResult | null>(null);

  // What-if & Batch scoring
  const [whatIfInputs, setWhatIfInputs] = useState<Record<string, string>>({});
  const [whatIfResult, setWhatIfResult] = useState<string | null>(null);
  const [whatIfWarnings, setWhatIfWarnings] = useState<string[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);

  // Compare state
  const [comparing, setComparing] = useState(false);
  const [compareRes, setCompareRes] = useState<MLCompareResult | null>(null);

  // Cluster state
  const [clusterCols, setClusterCols] = useState<string[]>([]);
  const [clusterK, setClusterK] = useState(3);
  const [clustering, setClustering] = useState(false);
  const [clusterRes, setClusterRes] = useState<MLClusterResult | null>(null);

  // Guide state
  const [guideSearch, setGuideSearch] = useState("");
  const [guideTask, setGuideTask] = useState("all");

  useEffect(() => {
    setTestSplitPct(settings.defaultTestSplit || 20);
    setSeed(settings.defaultSeed || 42);
  }, [settings.defaultTestSplit, settings.defaultSeed]);

  const loadConfig = useCallback(async () => {
    if (!status?.has_data) return;
    try {
      const [cfg, sch, gd] = await Promise.all([api.getMLConfig(), api.getSchema(), api.getMLGuide()]);
      setConfig(cfg);
      setSchema(sch);
      setGuide(gd);
      if (cfg.ready && cfg.default_target) {
        setTargetCol(cfg.default_target);
        setTaskType((cfg.task_type as "regression" | "classification") || "regression");
        setSelectedFeatures(cfg.recommended_features || []);
        setClusterCols((cfg.numeric_columns || []).slice(0, 4));
        if (cfg.datetime_columns?.length) setTimeCol(cfg.datetime_columns[0]);
      }
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to load ML config" : "Impossible de charger la configuration ML"), "error");
    }
  }, [status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, notify]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  // Seed default What-If inputs from schema sample values
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const f of selectedFeatures) {
      const colInfo = schema.find((s) => s.name === f);
      next[f] = colInfo?.sample_values?.[0] ?? "";
    }
    setWhatIfInputs(next);
    setWhatIfResult(null);
    setWhatIfWarnings([]);
  }, [selectedFeatures, schema]);

  const handleTargetChange = async (newTarget: string) => {
    setTargetCol(newTarget);
    setTrainRes(null);
    try {
      const det = await api.detectMLTask(newTarget);
      setTaskType(det.task_type as "regression" | "classification");
      setSelectedFeatures(det.recommended_features || []);
      setModelName("random_forest");
    } catch {}
  };

  const handleTrain = async () => {
    if (!targetCol || selectedFeatures.length === 0) return;
    setTraining(true);
    setWhatIfResult(null);
    try {
      const res = await api.trainML({
        target_col: targetCol,
        features: selectedFeatures,
        model_name: modelName,
        test_size: testSplitPct / 100,
        random_state: seed,
        chronological,
        time_column: chronological && timeCol ? timeCol : null,
      });
      setTrainRes(res);
      await onRefreshStatus();
      notify(lang === "en" ? `Trained ${res.model_name}` : `${res.model_name} entraîné`, "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Training failed" : "Échec de l'entraînement"), "error");
    } finally {
      setTraining(false);
    }
  };

  const handleCompare = async () => {
    if (!targetCol || selectedFeatures.length === 0) return;
    setComparing(true);
    try {
      // Same split settings as Train (incl. chronological), so the leaderboard matches training
      const payload = {
        target_col: targetCol,
        features: selectedFeatures,
        task_type: taskType,
        test_size: testSplitPct / 100,
        random_state: seed,
        chronological,
        time_column: chronological && timeCol ? timeCol : null,
      };
      const res = await api.compareML(payload);
      setCompareRes(res);
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Model comparison failed" : "Échec de la comparaison des modèles"), "error");
    } finally {
      setComparing(false);
    }
  };

  const handleCluster = async () => {
    if (clusterCols.length < 2) {
      notify((lang === "en" ? "Select at least 2 numeric columns for clustering." : "Sélectionnez au moins 2 colonnes numériques pour le clustering."), "error");
      return;
    }
    setClustering(true);
    try {
      const res = await api.clusterML({ features: clusterCols, k: clusterK, random_state: seed });
      setClusterRes(res);
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Clustering failed" : "Échec du clustering"), "error");
    } finally {
      setClustering(false);
    }
  };

  const handleWhatIf = async () => {
    if (!trainRes) return;
    const parsed: Record<string, any> = {};
    for (const [k, v] of Object.entries(whatIfInputs)) {
      const colInfo = schema.find((s) => s.name === k);
      const trimmed = (v ?? "").trim();
      // Empty fields are sent as null so the backend reports them as missing instead of guessing silently
      parsed[k] =
        trimmed === ""
          ? null
          : colInfo?.sem_type === "numeric" && !Number.isNaN(Number(trimmed))
            ? Number(trimmed)
            : trimmed;
    }
    try {
      const res = (await api.predictML(parsed)) as MLPredictResult;
      setWhatIfResult(String(res.prediction));
      const warns: string[] = [];
      if (res.invalid_features?.length) warns.push(fill(t.ml.whatIfInvalid, { cols: res.invalid_features.join(", ") }));
      if (res.missing_features?.length) warns.push(fill(t.ml.whatIfMissing, { cols: res.missing_features.join(", ") }));
      setWhatIfWarnings(warns);
    } catch (e: any) {
      setWhatIfResult(null);
      setWhatIfWarnings([]);
      notify(e.message || (lang === "en" ? "Prediction failed" : "Échec de la prédiction"), "error");
    }
  };

  const handleBatchCsv = async (file: File) => {
    setBatchLoading(true);
    try {
      const blob = await api.predictBatchML(file);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `scored_${file.name}`;
      a.click();
      URL.revokeObjectURL(url);
      notify((lang === "en" ? "Batch predictions downloaded." : "Prédictions par lot téléchargées."), "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Batch scoring failed" : "Échec du scoring par lot"), "error");
    } finally {
      setBatchLoading(false);
    }
  };

  const availableModels = taskType === "regression" ? REG_MODELS : CLF_MODELS;
  const activeGuideCard = guide.find((g) => (g.id === modelName || g.aliases.includes(modelName)) && g.task === taskType);

  const filteredGuide = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return guide.filter((g) => {
      const taskOk = guideTask === "all" || g.task === guideTask;
      const qOk =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.overview.toLowerCase().includes(q) ||
        g.importance.toLowerCase().includes(q);
      return taskOk && qOk;
    });
  }, [guide, guideSearch, guideTask]);

  if (!status?.has_data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <BrainCircuit className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
          <h2 className="text-base font-semibold">{t.common.noData}</h2>
          <Button className="mt-4" variant="outline" onClick={() => onNavigate("home")}>
            {t.shared.loadDataset}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-xl font-bold tracking-tight">{t.ml.title}</h1>
        <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
          {t.ml.subtitle}
        </p>
      </div>

      {!config?.ready ? (
        <Card>
          <CardContent className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            {lang === "en"
              ? "At least 10 rows are required for Machine Learning workflows."
              : "Au moins 10 lignes sont nécessaires pour le Machine Learning."}
          </CardContent>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="train" className="gap-1.5">
              <Play className="h-3.5 w-3.5" />
              {lang === "en" ? "Train & Evaluate" : "Entraîner & évaluer"}
            </TabsTrigger>
            <TabsTrigger value="compare" className="gap-1.5">
              <Trophy className="h-3.5 w-3.5" />
              {lang === "en" ? "Compare 6 Models" : "Comparer 6 modèles"}
            </TabsTrigger>
            <TabsTrigger value="cluster" className="gap-1.5">
              <ScatterChart className="h-3.5 w-3.5" />
              K-Means &amp; PCA
            </TabsTrigger>
            <TabsTrigger value="guide" className="gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              {lang === "en" ? "Model Guide (13)" : "Guide des modèles (13)"}
            </TabsTrigger>
          </TabsList>

          {/* 1. Train & Evaluate */}
          <TabsContent value="train">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left Configuration */}
              <div className="lg:col-span-4 space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">{t.ml.step1}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Select value={targetCol} onChange={(e) => handleTargetChange(e.target.value)}>
                      {config.columns.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: "var(--text-muted)" }}>{t.ml.taskDetected}:</span>
                      <Badge variant="outline" className="uppercase">{t.ml.tasks[taskType] ?? taskType}</Badge>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm">{t.ml.step2}</CardTitle>
                    <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                      {selectedFeatures.length} {lang === "en" ? "selected" : "sélectionnées"}
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                      {config.columns
                        .filter((c) => c !== targetCol)
                        .map((col) => {
                          const on = selectedFeatures.includes(col);
                          return (
                            <button
                              key={col}
                              type="button"
                              onClick={() =>
                                setSelectedFeatures((prev) =>
                                  prev.includes(col) ? prev.filter((x) => x !== col) : [...prev, col]
                                )
                              }
                              className="rounded-md border px-2 py-1 text-[11px] font-medium transition-all"
                              style={
                                on
                                  ? { backgroundColor: "var(--brand-accent)", borderColor: "var(--brand-accent)", color: "#ffffff" }
                                  : { backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }
                              }
                            >
                              {col}
                            </button>
                          );
                        })}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">{t.ml.step3}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium">{t.ml.modelType}</label>
                      <Select value={modelName} onChange={(e) => setModelName(e.target.value)}>
                        {availableModels.map((m) => (
                          <option key={m.id} value={m.id}>{m.label}</option>
                        ))}
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">
                          {lang === "en" ? "Test Split" : "Part de test"} ({testSplitPct}%)
                        </label>
                        <input
                          type="range"
                          min={10}
                          max={40}
                          value={testSplitPct}
                          onChange={(e) => setTestSplitPct(Number(e.target.value))}
                          className="w-full accent-[var(--brand-accent)]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">{lang === "en" ? "Random Seed" : "Graine aléatoire"}</label>
                        <Input
                          type="number"
                          value={seed}
                          onChange={(e) => setSeed(Number(e.target.value) || 42)}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    <div className="rounded-lg border p-2.5 space-y-2 text-xs" style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card-2)" }}>
                      <label className="flex items-center gap-2 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={chronological}
                          onChange={(e) => setChronological(e.target.checked)}
                        />
                        <span>{lang === "en" ? "Chronological Time-Series Split" : "Découpage chronologique (série temporelle)"}</span>
                      </label>
                      {chronological && config.datetime_columns.length > 0 && (
                        <Select value={timeCol} onChange={(e) => setTimeCol(e.target.value)} className="h-7 text-xs">
                          {config.datetime_columns.map((dt) => (
                            <option key={dt} value={dt}>
                              {lang === "en" ? "Order by" : "Trier par"} {dt}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>

                    <Button
                      className="w-full gap-1.5"
                      disabled={training || selectedFeatures.length === 0}
                      onClick={handleTrain}
                      style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                    >
                      {training ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      {training ? t.ml.training : t.ml.trainBtn}
                    </Button>
                  </CardContent>
                </Card>

                {activeGuideCard && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs font-semibold">{activeGuideCard.name}</CardTitle>
                      <CardDescription>{activeGuideCard.badge}</CardDescription>
                    </CardHeader>
                    <CardContent className="text-[11px] space-y-1.5" style={{ color: "var(--text-muted)" }}>
                      <p>{activeGuideCard.overview}</p>
                      <p className="text-emerald-500 font-medium">{activeGuideCard.bestFor}</p>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right Evaluation & Simulation */}
              <div className="lg:col-span-8 space-y-4">
                {!trainRes ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                      <Sliders className="h-10 w-10 mb-3 opacity-50" style={{ color: "var(--brand-accent)" }} />
                      <p className="text-xs max-w-md" style={{ color: "var(--text-muted)" }}>
                        {lang === "en"
                          ? "Configure target, predictors, and algorithm on the left, then click Train Model to see evaluation metrics, feature drivers, and What-If scoring."
                          : "Choisissez la cible, les variables prédictives et l'algorithme à gauche, puis cliquez sur Entraîner le Modèle pour voir les métriques, les facteurs clés et le simulateur What-If."}
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {/* Honest verdict first: is this model better than a simple guess? */}
                    {trainRes.verdict && <VerdictBanner verdict={trainRes.verdict} taskType={trainRes.task_type} t={t} />}

                    {/* Takeaway Banner */}
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <CardTitle className="text-base">{trainRes.model_name} — {trainRes.target_col}</CardTitle>
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {lang === "en" ? "Train" : "Entraînement"}: {trainRes.split_info.train_size} · Test: {trainRes.split_info.test_size}
                          </Badge>
                        </div>
                        <CardDescription>{t.ml.takeawayTitle}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <p className="rounded-lg p-3 text-xs leading-relaxed" style={{ backgroundColor: "var(--brand-accent-soft)" }}>
                          {trainRes.plain_language_takeaway}
                        </p>
                      </CardContent>
                    </Card>

                    {/* Metrics vs Dummy Baseline */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {Object.entries(trainRes.metrics).map(([metric, val]) => {
                        const base = trainRes.baseline_metrics?.[metric];
                        return (
                          <Card key={metric}>
                            <CardContent className="p-3.5">
                              <div className="text-[10px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                                {metric}
                              </div>
                              <div className="mt-1 font-mono text-xl font-bold">{val}</div>
                              {base !== undefined && (
                                <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                                  {lang === "en" ? "Dummy" : "Référence"}: {base}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>

                    {/* Feature Importance + Diagnostic Plot */}
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                      <Card>
                        <CardHeader className="pb-1">
                          <CardTitle className="text-sm">{t.ml.importanceTitle}</CardTitle>
                          <CardDescription>{trainRes.importance_summary}</CardDescription>
                        </CardHeader>
                        <CardContent>
                          {trainRes.importance_available === false ? (
                            <div className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                              {t.ml.importanceUnavailable}
                            </div>
                          ) : Object.keys(trainRes.feature_importances).length > 0 ? (
                            <PlotlyChart
                              height={290}
                              data={[
                                {
                                  type: "bar",
                                  orientation: "h",
                                  y: Object.keys(trainRes.feature_importances).slice(0, 10),
                                  x: Object.values(trainRes.feature_importances).slice(0, 10),
                                  marker: { color: accentHex },
                                },
                              ]}
                              layout={{
                                yaxis: { autorange: "reversed" },
                                xaxis: { title: (lang === "en" ? "Normalized Importance (%)" : "Importance normalisée (%)") },
                                margin: { t: 12, r: 20, b: 40, l: 110 },
                              }}
                            />
                          ) : (
                            <div className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                              {lang === "en" ? "No feature importance vector returned." : "Aucune importance de variable renvoyée."}
                            </div>
                          )}
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className="pb-1">
                          <CardTitle className="text-sm">
                            {trainRes.task_type === "regression"
                              ? lang === "en" ? "Actual vs Predicted (Test Set)" : "Réel vs prédit (jeu de test)"
                              : lang === "en" ? "Confusion Matrix (Test Set)" : "Matrice de confusion (jeu de test)"}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          {trainRes.task_type === "regression" && trainRes.actual_vs_predicted ? (
                            <PlotlyChart
                              height={290}
                              data={[
                                {
                                  type: "scatter",
                                  mode: "markers",
                                  x: trainRes.actual_vs_predicted.actual,
                                  y: trainRes.actual_vs_predicted.predicted,
                                  marker: { color: accentHex, opacity: 0.75, size: 7 },
                                  name: (lang === "en" ? "Predictions" : "Prédictions"),
                                },
                              ]}
                              layout={{
                                xaxis: { title: (lang === "en" ? "Actual" : "Réel") },
                                yaxis: { title: (lang === "en" ? "Predicted" : "Prédit") },
                                margin: { t: 16, r: 20, b: 44, l: 54 },
                              }}
                            />
                          ) : trainRes.confusion_matrix && trainRes.classes ? (
                            <PlotlyChart
                              height={290}
                              data={[
                                {
                                  type: "heatmap",
                                  z: trainRes.confusion_matrix,
                                  x: trainRes.classes,
                                  y: trainRes.classes,
                                  colorscale: "Blues",
                                  texttemplate: "%{z}",
                                },
                              ]}
                              layout={{
                                xaxis: { title: (lang === "en" ? "Predicted" : "Prédit") },
                                yaxis: { title: (lang === "en" ? "Actual" : "Réel"), autorange: "reversed" },
                                margin: { t: 16, r: 20, b: 48, l: 74 },
                              }}
                            />
                          ) : null}
                        </CardContent>
                      </Card>
                    </div>

                    {/* What-If & Batch Scoring */}
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                      <Card className="xl:col-span-8">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm">{t.ml.whatIfTitle}</CardTitle>
                          <CardDescription>{t.ml.whatIfDesc}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                            {trainRes.features.slice(0, 9).map((f) => (
                              <div key={f}>
                                <label className="mb-1 block truncate text-[11px] font-medium">{f}</label>
                                <Input
                                  value={whatIfInputs[f] ?? ""}
                                  onChange={(e) => setWhatIfInputs((prev) => ({ ...prev, [f]: e.target.value }))}
                                  className="h-8 text-xs"
                                />
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <Button size="sm" onClick={handleWhatIf} style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}>
                              {t.ml.predictBtn}
                            </Button>
                            {whatIfResult !== null && (
                              <div className="rounded-lg border px-3 py-1.5 text-xs" style={{ borderColor: "var(--brand-accent)", backgroundColor: "var(--brand-accent-soft)" }}>
                                {t.ml.predictionResult}: <strong className="font-mono">{whatIfResult}</strong>
                              </div>
                            )}
                          </div>
                          {whatIfResult !== null && whatIfWarnings.length > 0 && (
                            <Alert variant="warning" className="p-3">
                              <AlertDescription className="space-y-1">
                                {whatIfWarnings.map((w) => (
                                  <p key={w}>{w}</p>
                                ))}
                              </AlertDescription>
                            </Alert>
                          )}
                        </CardContent>
                      </Card>

                      <Card className="xl:col-span-4">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm">{lang === "en" ? "Batch CSV Scoring" : "Scoring CSV par lot"}</CardTitle>
                          <CardDescription>
                            {lang === "en"
                              ? "Upload new records to download predictions CSV."
                              : "Importez de nouveaux enregistrements pour télécharger les prédictions en CSV."}
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center hover:bg-zinc-500/5" style={{ borderColor: "var(--surface-line)" }}>
                            <input
                              type="file"
                              accept=".csv,.xlsx"
                              className="hidden"
                              onChange={(e) => {
                                if (e.target.files?.[0]) handleBatchCsv(e.target.files[0]);
                              }}
                            />
                            {batchLoading ? (
                              <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand-accent)" }} />
                            ) : (
                              <Upload className="h-6 w-6" style={{ color: "var(--brand-accent)" }} />
                            )}
                            <span className="mt-2 text-xs font-medium">
                              {lang === "en" ? "Upload CSV / Excel to Score" : "Importer un CSV / Excel à scorer"}
                            </span>
                          </label>
                        </CardContent>
                      </Card>
                    </div>
                  </>
                )}
              </div>
            </div>
          </TabsContent>

          {/* 2. Compare 6 Models */}
          <TabsContent value="compare" className="space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="text-xs">
                  {lang === "en" ? (
                    <>
                      Benchmarking all <strong>6 {taskType}</strong> algorithms predicting{" "}
                      <Badge variant="outline" className="font-mono">{targetCol}</Badge> using {selectedFeatures.length} features.
                    </>
                  ) : (
                    <>
                      Comparaison des <strong>6 algorithmes de {t.ml.tasks[taskType] ?? taskType}</strong> pour prédire{" "}
                      <Badge variant="outline" className="font-mono">{targetCol}</Badge> à partir de {selectedFeatures.length} variables.
                    </>
                  )}
                </div>
                <Button
                  size="sm"
                  disabled={comparing || selectedFeatures.length === 0}
                  onClick={handleCompare}
                  style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                >
                  {comparing ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Trophy className="h-4 w-4 mr-1.5" />}
                  {lang === "en" ? "Run 6-Model Benchmark" : "Lancer la comparaison des 6 modèles"}
                </Button>
              </CardContent>
            </Card>

            {compareRes && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <Card className="lg:col-span-6">
                  <CardHeader>
                    <CardTitle className="text-sm">{lang === "en" ? "Score Comparison Leaderboard" : "Classement des scores"}</CardTitle>
                    <CardDescription>
                      {compareRes.task_type === "regression" ? t.ml.rankedByR2 : t.ml.rankedByF1}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <PlotlyChart
                      height={320}
                      data={[
                        {
                          type: "bar",
                          orientation: "h",
                          y: compareRes.models.map((m) => m.name),
                          x: compareRes.models.map((m) =>
                            compareRes.task_type === "regression" ? m.r2 : m.f1_macro ?? m.f1
                          ),
                          marker: { color: accentHex },
                        },
                      ]}
                      layout={{
                        yaxis: { autorange: "reversed" },
                        xaxis: { title: compareRes.task_type === "regression" ? (lang === "en" ? "R² Score" : "Score R²") : "F1 macro" },
                        margin: { t: 12, r: 20, b: 40, l: 160 },
                      }}
                    />
                  </CardContent>
                </Card>

                <Card className="lg:col-span-6">
                  <CardHeader>
                    <CardTitle className="text-sm">{lang === "en" ? "Benchmark Table" : "Tableau comparatif"}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{lang === "en" ? "Model" : "Modèle"}</TableHead>
                          {compareRes.task_type === "regression" ? (
                            <>
                              <TableHead>R²</TableHead>
                              <TableHead>MAE</TableHead>
                              <TableHead>RMSE</TableHead>
                            </>
                          ) : (
                            <>
                              <TableHead>F1 macro</TableHead>
                              <TableHead>{t.ml.balancedAccuracy}</TableHead>
                              <TableHead>{lang === "en" ? "Accuracy" : "Exactitude"}</TableHead>
                            </>
                          )}
                          <TableHead>{lang === "en" ? "Time" : "Durée"}</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {compareRes.models.map((m, i) => (
                          <TableRow key={m.id}>
                            <TableCell className="font-semibold">
                              {i === 0 ? "★ " : ""}
                              {m.name}
                            </TableCell>
                            {compareRes.task_type === "regression" ? (
                              <>
                                <TableCell className="font-mono">{m.r2}</TableCell>
                                <TableCell className="font-mono">{m.mae}</TableCell>
                                <TableCell className="font-mono">{m.rmse}</TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell className="font-mono">{((m.f1_macro ?? m.f1) * 100).toFixed(1)}%</TableCell>
                                <TableCell className="font-mono">
                                  {m.balanced_accuracy !== undefined ? `${(m.balanced_accuracy * 100).toFixed(1)}%` : "—"}
                                </TableCell>
                                <TableCell className="font-mono">{(m.accuracy * 100).toFixed(1)}%</TableCell>
                              </>
                            )}
                            <TableCell className="font-mono text-[11px]">{m.training_time_ms} ms</TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setModelName(m.id);
                                  setActiveTab("train");
                                }}
                              >
                                {lang === "en" ? "Select" : "Choisir"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* 3. K-Means & PCA Clustering */}
          <TabsContent value="cluster" className="space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  {lang === "en" ? "K-Means Segmentation + 2D PCA Projection" : "Segmentation K-Means + projection PCA 2D"}
                </CardTitle>
                <CardDescription>
                  {lang === "en"
                    ? "Select at least 2 numeric features and choose cluster count K."
                    : "Sélectionnez au moins 2 variables numériques et choisissez le nombre de clusters K."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {config.numeric_columns.map((col) => {
                    const on = clusterCols.includes(col);
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          setClusterCols((prev) =>
                            prev.includes(col) ? prev.filter((x) => x !== col) : [...prev, col]
                          )
                        }
                        className="rounded-md border px-2.5 py-1 text-xs font-medium"
                        style={
                          on
                            ? { backgroundColor: "var(--brand-accent)", borderColor: "var(--brand-accent)", color: "#ffffff" }
                            : { backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }
                        }
                      >
                        {col}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 text-xs">
                    <span>Clusters (K = {clusterK}) :</span>
                    <input
                      type="range"
                      min={2}
                      max={8}
                      value={clusterK}
                      onChange={(e) => setClusterK(Number(e.target.value))}
                      className="w-36 accent-[var(--brand-accent)]"
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={clustering || clusterCols.length < 2}
                    onClick={handleCluster}
                    style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                  >
                    {clustering ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                    {lang === "en" ? "Run K-Means Clustering" : "Lancer le clustering K-Means"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {clusterRes && (
              <>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader className="pb-1">
                      <CardTitle className="text-sm">{lang === "en" ? "2D PCA Cluster Projection" : "Projection PCA 2D des clusters"}</CardTitle>
                      <CardDescription>
                        {lang === "en" ? "Explained Variance" : "Variance expliquée"}: PC1 {clusterRes.explained_variance[0]?.toFixed(1)}% · PC2 {clusterRes.explained_variance[1]?.toFixed(1)}%
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <PlotlyChart
                        height={340}
                        data={Array.from(new Set(clusterRes.projected_points.map((p) => p.cluster))).map((cid) => {
                          const pts = clusterRes.projected_points.filter((p) => p.cluster === cid);
                          return {
                            type: "scatter",
                            mode: "markers",
                            name: `Cluster ${cid}`,
                            x: pts.map((p) => p.x),
                            y: pts.map((p) => p.y),
                            marker: { size: 7, opacity: 0.8 },
                          };
                        })}
                        layout={{
                          xaxis: { title: lang === "en" ? "PCA Component 1" : "Composante PCA 1" },
                          yaxis: { title: lang === "en" ? "PCA Component 2" : "Composante PCA 2" },
                        }}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-1">
                      <CardTitle className="text-sm">{lang === "en" ? "Elbow Inertia Curve" : "Courbe du coude (inertie)"}</CardTitle>
                      <CardDescription>
                        {lang === "en" ? "Current K" : "K actuel"}={clusterRes.k} {lang === "en" ? "Inertia" : "Inertie"}: {clusterRes.inertia.toLocaleString()}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <PlotlyChart
                        height={340}
                        data={[
                          {
                            type: "scatter",
                            mode: "lines+markers",
                            x: clusterRes.elbow.map((e) => e.k),
                            y: clusterRes.elbow.map((e) => e.inertia),
                            line: { color: accentHex, width: 3 },
                            marker: { size: 8, color: accentHex },
                          },
                        ]}
                        layout={{
                          xaxis: { title: lang === "en" ? "Number of Clusters (K)" : "Nombre de clusters (K)", dtick: 1 },
                          yaxis: { title: lang === "en" ? "Inertia (WCSS)" : "Inertie (WCSS)" },
                        }}
                      />
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">{lang === "en" ? "Cluster Centroid Profiles" : "Profils des centroïdes"}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Cluster</TableHead>
                          <TableHead>{lang === "en" ? "Size" : "Taille"}</TableHead>
                          {Object.keys(clusterRes.cluster_profiles[0]?.means || {}).map((col) => (
                            <TableHead key={col}>
                              {lang === "en" ? "Mean" : "Moyenne"} {col}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {clusterRes.cluster_profiles.map((cp) => (
                          <TableRow key={cp.cluster}>
                            <TableCell className="font-semibold">Cluster {cp.cluster}</TableCell>
                            <TableCell className="font-mono">{cp.size.toLocaleString()}</TableCell>
                            {Object.values(cp.means).map((val, i) => (
                              <TableCell key={i} className="font-mono">{val}</TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* 4. Model Guide */}
          <TabsContent value="guide" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                <Input
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  placeholder={lang === "en" ? "Search models..." : "Rechercher un modèle..."}
                  className="pl-8 text-xs"
                />
              </div>
              <div className="flex gap-1.5">
                {["all", "regression", "classification", "clustering"].map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => setGuideTask(tk)}
                    className="rounded-lg border px-3 py-1 text-xs font-medium capitalize"
                    style={
                      guideTask === tk
                        ? { backgroundColor: "var(--brand-accent)", borderColor: "var(--brand-accent)", color: "#ffffff" }
                        : { backgroundColor: "var(--surface-card)", borderColor: "var(--surface-line)" }
                    }
                  >
                    {t.ml.tasks[tk] ?? tk}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredGuide.map((item) => (
                <Card key={`${item.task}-${item.id}`} className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm">{item.name}</CardTitle>
                      <Badge variant="outline" className="text-[10px] uppercase">{t.ml.tasks[item.task] ?? item.task}</Badge>
                    </div>
                    <CardDescription>{item.badge}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p style={{ color: "var(--text-muted)" }}>{item.overview}</p>
                    <div className="rounded-lg p-2 text-[11px]" style={{ backgroundColor: "var(--surface-card-2)" }}>
                      <strong>{lang === "en" ? "Best for:" : "Idéal pour :"}</strong> {item.bestFor}
                    </div>
                    <div className="text-[11px] text-amber-500">
                      <strong>{lang === "en" ? "Watch out:" : "Attention :"}</strong> {item.watchOut}
                    </div>
                    {item.task === "clustering" ? (
                      <Button size="sm" variant="outline" className="w-full" onClick={() => setActiveTab("cluster")}>
                        {lang === "en" ? "Open Clustering" : "Ouvrir le clustering"}
                      </Button>
                    ) : item.task === taskType ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          setModelName(item.id);
                          setActiveTab("train");
                        }}
                      >
                        {lang === "en" ? "Select for" : "Choisir pour la"} {t.ml.tasks[taskType] ?? taskType}
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
