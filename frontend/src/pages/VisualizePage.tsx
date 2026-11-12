import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Sparkles,
  Sliders,
  Send,
  Pin,
  CheckCircle,
  Lightbulb,
  Info,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PlotlyChart } from "@/components/PlotlyChart";
import { api, ChartRecommendation, SchemaColumn, NLQResult } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";

interface VisualizePageProps {
  lang: Language;
  onChartPinned: () => void;
}

export function VisualizePage({ lang, onChartPinned }: VisualizePageProps) {
  const t = translations[lang];

  const [schema, setSchema] = useState<SchemaColumn[]>([]);

  // Recommender state
  const [selectedCols, setSelectedCols] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<ChartRecommendation[]>([]);
  const [recLoading, setRecLoading] = useState(false);

  // Manual Builder state
  const [chartType, setChartType] = useState("bar");
  const [xAxis, setXAxis] = useState("");
  const [yAxis, setYAxis] = useState("");
  const [agg, setAgg] = useState("sum");
  const [colorCol, setColorCol] = useState("");
  const [chartTitle, setChartTitle] = useState("");
  const [builtChart, setBuiltChart] = useState<any>(null);
  const [builtSpec, setBuiltSpec] = useState<any>(null);
  const [buildLoading, setBuildLoading] = useState(false);

  // NLQ state
  const [nlqQuery, setNlqQuery] = useState("");
  const [nlqResult, setNlqResult] = useState<NLQResult | null>(null);
  const [nlqLoading, setNlqLoading] = useState(false);

  const [pinnedSuccess, setPinnedSuccess] = useState<string | null>(null);

  useEffect(() => {
    api.getSchema().then((cols) => {
      setSchema(cols);
      if (cols.length >= 2) {
        setSelectedCols([cols[0].name, cols[1].name]);
        setXAxis(cols[0].name);
        setYAxis(cols[1].name);
      }
    }).catch(console.error);
  }, []);

  const handleToggleCol = (colName: string) => {
    setSelectedCols((prev) =>
      prev.includes(colName) ? prev.filter((c) => c !== colName) : [...prev, colName].slice(0, 4)
    );
  };

  const handleGenerateRecs = async () => {
    if (selectedCols.length === 0) return;
    try {
      setRecLoading(true);
      const recs = await api.recommendCharts(selectedCols);
      setRecommendations(recs);
    } catch (err: any) {
      alert(`Error generating recommendations: ${err.message}`);
    } finally {
      setRecLoading(false);
    }
  };

  const handleBuildChart = async () => {
    try {
      setBuildLoading(true);
      const spec: Record<string, any> = {
        chart_type: chartType,
        x: xAxis || undefined,
        y: yAxis || undefined,
        agg: agg || undefined,
        color: colorCol || undefined,
        title: chartTitle || `${chartType.toUpperCase()} of ${yAxis || xAxis}`,
      };
      const res = await api.buildChart(spec);
      setBuiltChart(res.plotly_json);
      setBuiltSpec(res.spec);
    } catch (err: any) {
      alert(`Error building chart: ${err.message}`);
    } finally {
      setBuildLoading(false);
    }
  };

  const handleRunNLQ = async (queryText?: string) => {
    const q = queryText || nlqQuery;
    if (!q) return;
    try {
      setNlqLoading(true);
      const res = await api.runNLQ(q);
      setNlqResult(res);
    } catch (err: any) {
      alert(`Error running query: ${err.message}`);
    } finally {
      setNlqLoading(false);
    }
  };

  const handlePin = async (spec: Record<string, any>, key: string) => {
    try {
      await api.pinChart(spec);
      onChartPinned();
      setPinnedSuccess(key);
      setTimeout(() => setPinnedSuccess(null), 2500);
    } catch (err: any) {
      alert(`Failed to pin chart: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {t.visualize.title}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {t.visualize.subtitle}
        </p>
      </div>

      <Tabs defaultValue="recommender">
        <TabsList className="grid w-full max-w-md grid-cols-3 text-xs">
          <TabsTrigger value="recommender">{t.visualize.tabs.recommender}</TabsTrigger>
          <TabsTrigger value="builder">{t.visualize.tabs.builder}</TabsTrigger>
          <TabsTrigger value="nlq">{t.visualize.tabs.nlq}</TabsTrigger>
        </TabsList>

        {/* TAB 1: Smart Recommender */}
        <TabsContent value="recommender" className="space-y-6 pt-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t.visualize.recommender.selectCols}</CardTitle>
              <CardDescription className="text-xs">
                Pick up to 4 columns. The engine will rank visual representations based on statistical distributions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {schema.map((col) => {
                  const isChecked = selectedCols.includes(col.name);
                  return (
                    <button
                      key={col.name}
                      onClick={() => handleToggleCol(col.name)}
                      className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        isChecked
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <span className="mr-1.5 font-mono text-[10px] text-zinc-400 uppercase">
                        {col.sem_type}
                      </span>
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>

              <Button
                size="sm"
                className="text-xs"
                disabled={selectedCols.length === 0 || recLoading}
                onClick={handleGenerateRecs}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                {recLoading ? t.common.loading : t.visualize.recommender.generate}
              </Button>
            </CardContent>
          </Card>

          {/* Recommendations Grid */}
          {recommendations.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {recommendations.map((rec, i) => {
                const key = `rec-${i}`;
                const isPinned = pinnedSuccess === key;
                return (
                  <Card key={i} className="overflow-hidden flex flex-col justify-between">
                    <CardHeader className="p-4 pb-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className="font-mono text-[10px] uppercase">
                          {rec.chart_type}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          Score: {Math.round(rec.score * 100)}%
                        </Badge>
                      </div>
                      <CardTitle className="text-sm mt-1">{rec.title}</CardTitle>
                      <CardDescription className="text-xs">{rec.reason}</CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <div className="rounded-md border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-900 dark:bg-zinc-900/50">
                        <PlotlyChart plotlyJson={rec.plotly_json} height={320} />
                      </div>
                      <div className="mt-3 flex justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          disabled={isPinned}
                          onClick={() => handlePin(rec.spec, key)}
                        >
                          {isPinned ? (
                            <>
                              <CheckCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                              {t.common.pinned}
                            </>
                          ) : (
                            <>
                              <Pin className="mr-1.5 h-3.5 w-3.5" />
                              {t.common.pinToDashboard}
                            </>
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="p-12 text-center text-xs text-zinc-400">
              {t.visualize.recommender.noRecs}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Manual Builder */}
        <TabsContent value="builder" className="space-y-6 pt-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Configure Visualization</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">{t.visualize.builder.chartType}</label>
                  <Select
                    value={chartType}
                    onChange={(e) => setChartType(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    <option value="bar">Bar Chart</option>
                    <option value="line">Line Chart</option>
                    <option value="scatter">Scatter Plot</option>
                    <option value="histogram">Histogram</option>
                    <option value="box">Box Plot</option>
                    <option value="pie">Pie Chart</option>
                    <option value="heatmap">Heatmap</option>
                    <option value="area">Area Chart</option>
                    <option value="violin">Violin Plot</option>
                    <option value="sunburst">Sunburst</option>
                  </Select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-zinc-500">{t.visualize.builder.xAxis}</label>
                  <Select
                    value={xAxis}
                    onChange={(e) => setXAxis(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    <option value="">None</option>
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-zinc-500">{t.visualize.builder.yAxis}</label>
                  <Select
                    value={yAxis}
                    onChange={(e) => setYAxis(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    <option value="">None</option>
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-zinc-500">{t.visualize.builder.agg}</label>
                  <Select
                    value={agg}
                    onChange={(e) => setAgg(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    <option value="sum">Sum</option>
                    <option value="mean">Average (Mean)</option>
                    <option value="count">Count</option>
                    <option value="min">Minimum</option>
                    <option value="max">Maximum</option>
                  </Select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-zinc-500">{t.visualize.builder.colorBy}</label>
                  <Select
                    value={colorCol}
                    onChange={(e) => setColorCol(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    <option value="">None</option>
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-zinc-500">{t.visualize.builder.chartTitle}</label>
                  <Input
                    placeholder="Custom title..."
                    value={chartTitle}
                    onChange={(e) => setChartTitle(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>

              <Button
                size="sm"
                className="text-xs"
                disabled={buildLoading}
                onClick={handleBuildChart}
              >
                {buildLoading ? t.common.loading : t.visualize.builder.render}
              </Button>
            </CardContent>
          </Card>

          {/* Built Chart Result */}
          {builtChart && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm">{builtSpec?.title || "Custom Chart"}</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => handlePin(builtSpec, "manual")}
                >
                  {pinnedSuccess === "manual" ? (
                    <>
                      <CheckCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                      {t.common.pinned}
                    </>
                  ) : (
                    <>
                      <Pin className="mr-1.5 h-3.5 w-3.5" />
                      {t.common.pinToDashboard}
                    </>
                  )}
                </Button>
              </CardHeader>
              <CardContent>
                <PlotlyChart plotlyJson={builtChart} height={400} />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: Natural Language Query */}
        <TabsContent value="nlq" className="space-y-6 pt-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Natural Language Analytics</CardTitle>
              <CardDescription className="text-xs">
                Ask questions in plain English or French. The query engine uses deterministic grammar rules or Gemini to produce exact visualizations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex space-x-2">
                <Input
                  placeholder={t.visualize.nlq.placeholder}
                  value={nlqQuery}
                  onChange={(e) => setNlqQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleRunNLQ()}
                  className="text-xs"
                />
                <Button
                  size="sm"
                  className="text-xs"
                  disabled={!nlqQuery || nlqLoading}
                  onClick={() => handleRunNLQ()}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  {nlqLoading ? t.common.loading : t.visualize.nlq.run}
                </Button>
              </div>

              {/* Sample Quick Questions */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-500">
                <span className="text-[11px] font-medium text-zinc-400">Suggestions:</span>
                {[
                  "show total revenue by region",
                  "distribution of customer age",
                  "top 5 categories by profit",
                ].map((sampleQ) => (
                  <button
                    key={sampleQ}
                    onClick={() => {
                      setNlqQuery(sampleQ);
                      handleRunNLQ(sampleQ);
                    }}
                    className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    {sampleQ}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* NLQ Result */}
          {nlqResult && (
            <div>
              {nlqResult.success ? (
                <Card>
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Badge variant="secondary" className="text-[10px]">
                          {nlqResult.provider || "Rule Parser"}
                        </Badge>
                        <span className="text-xs text-zinc-500">
                          {nlqResult.explanation}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => handlePin(nlqResult.spec || {}, "nlq")}
                      >
                        {pinnedSuccess === "nlq" ? (
                          <>
                            <CheckCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                            {t.common.pinned}
                          </>
                        ) : (
                          <>
                            <Pin className="mr-1.5 h-3.5 w-3.5" />
                            {t.common.pinToDashboard}
                          </>
                        )}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <PlotlyChart plotlyJson={nlqResult.plotly_json} height={380} />
                  </CardContent>
                </Card>
              ) : (
                <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {nlqResult.error || "Could not interpret query. Try rephrasing."}
                </div>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
