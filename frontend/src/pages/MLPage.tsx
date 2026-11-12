import React, { useEffect, useState } from "react";
import {
  BrainCircuit,
  Cpu,
  BarChart2,
  CheckCircle,
  HelpCircle,
  ArrowRight,
  Play,
  RotateCw,
  Calculator,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { PlotlyChart } from "@/components/PlotlyChart";
import { api, MLConfig, MLTrainResult, SchemaColumn } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";
import type { PageId } from "@/components/Sidebar";

interface MLPageProps {
  lang: Language;
  onNavigate: (page: PageId) => void;
}

export function MLPage({ lang, onNavigate }: MLPageProps) {
  const t = translations[lang];

  const [loadingConfig, setLoadingConfig] = useState(false);
  const [config, setConfig] = useState<MLConfig | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);

  // Selection states
  const [targetCol, setTargetCol] = useState("");
  const [taskType, setTaskType] = useState("classification");
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [modelName, setModelName] = useState("random_forest");

  // Training & Results
  const [training, setTraining] = useState(false);
  const [trainResult, setTrainResult] = useState<MLTrainResult | null>(null);

  // What-If Simulator
  const [simulatorInputs, setSimulatorInputs] = useState<Record<string, any>>({});
  const [prediction, setPrediction] = useState<any>(null);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    setLoadingConfig(true);
    Promise.all([api.getMLConfig(), api.getSchema()])
      .then(([cfg, s]) => {
        setConfig(cfg);
        setSchema(s);
        if (cfg.ready && cfg.default_target) {
          setTargetCol(cfg.default_target);
          setTaskType(cfg.task_type);
          setSelectedFeatures(cfg.recommended_features);
        }
      })
      .catch(console.error)
      .finally(() => setLoadingConfig(false));
  }, []);

  const handleTargetChange = async (col: string) => {
    setTargetCol(col);
    try {
      const res = await api.detectMLTask(col);
      setTaskType(res.task_type);
      setSelectedFeatures(res.recommended_features);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleToggleFeature = (col: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(col) ? prev.filter((f) => f !== col) : [...prev, col]
    );
  };

  const handleTrain = async () => {
    if (!targetCol || selectedFeatures.length === 0) return;
    try {
      setTraining(true);
      const res = await api.trainML(targetCol, selectedFeatures, modelName);
      setTrainResult(res);

      // Initialize simulator inputs with defaults
      const initInputs: Record<string, any> = {};
      selectedFeatures.forEach((f) => {
        const colProf = schema.find((c) => c.name === f);
        initInputs[f] = colProf?.sample_values?.[0] || "0";
      });
      setSimulatorInputs(initInputs);
      setPrediction(null);
    } catch (err: any) {
      alert(`Model training error: ${err.message}`);
    } finally {
      setTraining(false);
    }
  };

  const handlePredict = async () => {
    try {
      setPredicting(true);
      // Format inputs based on schema types
      const formatted: Record<string, any> = {};
      Object.entries(simulatorInputs).forEach(([k, v]) => {
        const colProf = schema.find((c) => c.name === k);
        if (colProf?.sem_type === "numeric") {
          formatted[k] = parseFloat(v) || 0;
        } else {
          formatted[k] = v;
        }
      });
      const res = await api.predictML(formatted);
      setPrediction(res.prediction);
    } catch (err: any) {
      alert(`Prediction failed: ${err.message}`);
    } finally {
      setPredicting(false);
    }
  };

  if (!config?.ready && !loadingConfig) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 p-12 text-center dark:border-zinc-800">
        <BrainCircuit className="mb-3 h-10 w-10 text-zinc-400" />
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Dataset Not Ready for Machine Learning
        </h3>
        <p className="mt-1 text-xs text-zinc-500">
          Load a dataset with at least 10 observations to train predictive models.
        </p>
        <Button size="sm" variant="outline" className="mt-4 text-xs" onClick={() => onNavigate("home")}>
          Go to Samples
        </Button>
      </div>
    );
  }

  // Feature Importance Chart Spec
  const importanceChart = trainResult
    ? {
        data: [
          {
            type: "bar",
            x: Object.values(trainResult.feature_importances),
            y: Object.keys(trainResult.feature_importances),
            orientation: "h",
            marker: { color: "#18181b" },
          },
        ],
        layout: {
          title: "Feature Importance (Permutation)",
          xaxis: { title: "Importance Score" },
          yaxis: { autorange: "reversed" },
          margin: { l: 120, r: 20, t: 40, b: 40 },
        },
      }
    : null;

  // Actual vs Predicted Chart Spec (for regression)
  const actualVsPredChart =
    trainResult && trainResult.actual_vs_predicted
      ? {
          data: [
            {
              type: "scatter",
              mode: "markers",
              x: trainResult.actual_vs_predicted.actual,
              y: trainResult.actual_vs_predicted.predicted,
              marker: { color: "#2563eb", size: 6, opacity: 0.6 },
              name: "Predictions",
            },
            {
              type: "line",
              x: [
                Math.min(...trainResult.actual_vs_predicted.actual),
                Math.max(...trainResult.actual_vs_predicted.actual),
              ],
              y: [
                Math.min(...trainResult.actual_vs_predicted.actual),
                Math.max(...trainResult.actual_vs_predicted.actual),
              ],
              line: { color: "#ef4444", dash: "dash" },
              name: "Perfect Fit",
            },
          ],
          layout: {
            title: "Actual vs. Predicted",
            xaxis: { title: "Actual Value" },
            yaxis: { title: "Predicted Value" },
            margin: { l: 50, r: 20, t: 40, b: 40 },
          },
        }
      : null;

  return (
    <div className="space-y-6 pb-12">
      {/* Title */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {t.ml.title}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {t.ml.subtitle}
        </p>
      </div>

      {/* Configuration Grid */}
      <Card className="shadow-xs">
        <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Model Studio</CardTitle>
              <CardDescription className="text-xs">
                Configure target, select features, choose algorithm, and train.
              </CardDescription>
            </div>

            {/* Stepper indicators */}
            <div className="flex items-center space-x-1.5 text-[11px] font-medium text-zinc-400">
              <span className={`px-2 py-0.5 rounded-full ${targetCol ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-800"}`}>
                1. Target
              </span>
              <span>→</span>
              <span className={`px-2 py-0.5 rounded-full ${selectedFeatures.length > 0 ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "bg-zinc-100 dark:bg-zinc-800"}`}>
                2. Features ({selectedFeatures.length})
              </span>
              <span>→</span>
              <span className="px-2 py-0.5 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                3. Algorithm
              </span>
              <span>→</span>
              <span className={`px-2 py-0.5 rounded-full ${trainResult ? "bg-emerald-600 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}>
                4. Evaluation
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Step 1: Target Variable */}
            <div>
              <label className="text-[11px] font-medium text-zinc-500">{t.ml.step1}</label>
              <Select
                value={targetCol}
                onChange={(e) => handleTargetChange(e.target.value)}
                className="h-8 text-xs mt-1"
              >
                {config?.columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
              <div className="mt-2 flex items-center space-x-1.5">
                <span className="text-[11px] text-zinc-400">{t.ml.taskDetected}:</span>
                <Badge variant="outline" className="text-[10px] uppercase font-mono">
                  {taskType}
                </Badge>
              </div>
            </div>

            {/* Step 3: Model Algorithm */}
            <div>
              <label className="text-[11px] font-medium text-zinc-500">{t.ml.step3}</label>
              <Select
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="h-8 text-xs mt-1"
              >
                <option value="random_forest">Random Forest</option>
                <option value="gradient_boosting">Gradient Boosting</option>
                <option value="linear">Linear / Logistic Regression</option>
                <option value="decision_tree">Decision Tree</option>
              </Select>
            </div>

            {/* Step 4: Train Action */}
            <div className="flex flex-col justify-end">
              <Button
                className="h-8 text-xs"
                disabled={training || selectedFeatures.length === 0}
                onClick={handleTrain}
              >
                <Play className="mr-1.5 h-3.5 w-3.5" />
                {training ? t.ml.training : t.ml.trainBtn}
              </Button>
            </div>
          </div>

          {/* Step 2: Features Multi-select */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <label className="text-[11px] font-medium text-zinc-500 block mb-2">
              {t.ml.step2} ({selectedFeatures.length} selected)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {config?.columns
                .filter((c) => c !== targetCol)
                .map((col) => {
                  const isSelected = selectedFeatures.includes(col);
                  return (
                    <button
                      key={col}
                      onClick={() => handleToggleFeature(col)}
                      className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        isSelected
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Model Results */}
      {trainResult && (
        <div className="space-y-6">
          {/* Executive Takeaway */}
          <Card className="border-l-4 border-l-blue-600 bg-blue-50/20 dark:bg-blue-950/20">
            <CardHeader className="p-4">
              <div className="flex items-center space-x-2">
                <Cpu className="h-4 w-4 text-blue-600" />
                <CardTitle className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                  {t.ml.takeawayTitle}
                </CardTitle>
              </div>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-1 leading-relaxed">
                {trainResult.plain_language_takeaway}
              </p>
            </CardHeader>
          </Card>

          {/* Performance Benchmark Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t.ml.metricsTitle}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.ml.metric}</TableHead>
                    <TableHead>{t.ml.modelScore}</TableHead>
                    <TableHead>{t.ml.baselineScore}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(trainResult.metrics).map(([metric, val]) => (
                    <TableRow key={metric}>
                      <TableCell className="font-mono text-xs uppercase">{metric}</TableCell>
                      <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {typeof val === "number" ? val.toFixed(4) : String(val)}
                      </TableCell>
                      <TableCell className="text-zinc-500">
                        {trainResult.baseline_metrics[metric] !== undefined
                          ? trainResult.baseline_metrics[metric].toFixed(4)
                          : "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {importanceChart && (
              <Card className="p-4">
                <PlotlyChart plotlyJson={importanceChart} height={320} />
              </Card>
            )}

            {actualVsPredChart && (
              <Card className="p-4">
                <PlotlyChart plotlyJson={actualVsPredChart} height={320} />
              </Card>
            )}
          </div>

          {/* What-If Simulator */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center space-x-2">
                <Calculator className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                <CardTitle className="text-sm">{t.ml.whatIfTitle}</CardTitle>
              </div>
              <CardDescription className="text-xs">{t.ml.whatIfDesc}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {selectedFeatures.map((f) => (
                  <div key={f}>
                    <label className="text-[11px] font-medium text-zinc-500 truncate block">
                      {f}
                    </label>
                    <Input
                      value={simulatorInputs[f] || ""}
                      onChange={(e) =>
                        setSimulatorInputs({ ...simulatorInputs, [f]: e.target.value })
                      }
                      className="h-8 text-xs mt-1"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center space-x-4 pt-2">
                <Button
                  size="sm"
                  className="text-xs"
                  disabled={predicting}
                  onClick={handlePredict}
                >
                  {predicting ? t.common.loading : t.ml.predictBtn}
                </Button>

                {prediction !== null && (
                  <div className="flex items-center space-x-2 rounded-md bg-zinc-100 px-3 py-1.5 dark:bg-zinc-800">
                    <span className="text-xs text-zinc-500">{t.ml.predictionResult}:</span>
                    <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-50">
                      {typeof prediction === "number" ? prediction.toFixed(2) : String(prediction)}
                    </span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
