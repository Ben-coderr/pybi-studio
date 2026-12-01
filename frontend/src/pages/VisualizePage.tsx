import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Sparkles,
  MessageSquare,
  Pin,
  Search,
  Download,
  Loader2,
  Wand2,
} from "lucide-react";
import type {
  BuiltChartResponse,
  ChartCatalogItem,
  ChartRecommendation,
  NLQResult,
  PageId,
  SchemaColumn,
  SystemStatus,
} from "@/types/api";
import { api } from "@/lib/api";
import {
  translations,
  type Language,
  aggLabel,
  chartCategoryLabel,
  chartName,
  chartText,
  dataNeededLabel,
  semTypeLabel,
} from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";

interface VisualizePageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function VisualizePage({ status, lang, onRefreshStatus, onNavigate }: VisualizePageProps) {
  const t = translations[lang];
  const { notify } = useTheme();

  const [activeTab, setActiveTab] = useState("builder");
  const [catalog, setCatalog] = useState<ChartCatalogItem[]>([]);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);

  // Builder state
  const [chartSearch, setChartSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [chartType, setChartType] = useState("bar");
  const [xCol, setXCol] = useState("");
  const [yCol, setYCol] = useState("");
  const xColRef = useRef("");
  xColRef.current = xCol;
  const [colorCol, setColorCol] = useState("");
  const [sizeCol, setSizeCol] = useState("");
  const [aggregation, setAggregation] = useState("sum");
  const [sortBy, setSortBy] = useState("none");
  const [topN, setTopN] = useState("15");
  const [chartTitle, setChartTitle] = useState("");
  const [built, setBuilt] = useState<BuiltChartResponse | null>(null);
  const [building, setBuilding] = useState(false);

  // Recommender state
  const [recCols, setRecCols] = useState<string[]>([]);
  const [recs, setRecs] = useState<ChartRecommendation[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  // NLQ state
  const [nlqQuery, setNlqQuery] = useState("");
  const [nlqRes, setNlqRes] = useState<NLQResult | null>(null);
  const [runningNlq, setRunningNlq] = useState(false);

  // Guide search
  const [guideSearch, setGuideSearch] = useState("");

  useEffect(() => {
    api.getChartCatalog().then(setCatalog).catch(() => {});
  }, []);

  const loadSchema = useCallback(async () => {
    if (!status?.has_data) return;
    try {
      const sch = await api.getSchema();
      setSchema(sch);
      if (sch.length > 0) {
        // Backend picks a meaningful default (e.g. total revenue by region, average price — never sum of prices).
        const d = await api.getChartDefaults().catch(() => null);
        const cat = d?.x || sch.find((c) => c.sem_type === "categorical" || c.sem_type === "datetime")?.name || sch[0].name;
        const num = d?.y ?? sch.find((c) => c.sem_type === "numeric")?.name ?? "";
        const exists = (v: string) => !!v && sch.some((c) => c.name === v);
        const keepCurrent = exists(xColRef.current);
        setXCol(keepCurrent ? xColRef.current : cat);
        setYCol((v) => (keepCurrent && exists(v) ? v : num));
        if (!keepCurrent && d?.aggregation) setAggregation(d.aggregation);
      }
    } catch {}
  }, [status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps]);

  useEffect(() => {
    loadSchema();
  }, [loadSchema]);

  const runBuildChart = useCallback(
    async (overrideSpec?: Record<string, any>) => {
      if (!status?.has_data) return;
      const spec = overrideSpec || {
        chart_type: chartType,
        x: xCol || null,
        y: yCol || null,
        color: colorCol || null,
        size: sizeCol || null,
        aggregation,
        sort_by: sortBy,
        top_n: topN ? Number(topN) : null,
        title: chartTitle.trim(),
      };
      if (!spec.x && !spec.y) return;
      setBuilding(true);
      try {
        const res = await api.buildChart(spec);
        setBuilt(res);
      } catch (e: any) {
        notify(e.message || (lang === "en" ? "Chart render failed" : "Échec du rendu du graphique"), "error");
      } finally {
        setBuilding(false);
      }
    },
    [status?.has_data, chartType, xCol, yCol, colorCol, sizeCol, aggregation, sortBy, topN, chartTitle, notify]
  );

  useEffect(() => {
    if (status?.has_data && (xCol || yCol)) {
      runBuildChart();
    }
  }, [status?.has_data, chartType, xCol, yCol, colorCol, sizeCol, aggregation, sortBy, topN]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePinSpec = async (spec: Record<string, any>) => {
    try {
      await api.pinChart(spec);
      await onRefreshStatus();
      notify(t.common.pinned, "success");
    } catch (e: any) {
      notify(e.message || t.shared.errors.pinFailed, "error");
    }
  };

  const categories = useMemo(() => {
    const cats = Array.from(new Set(catalog.map((c) => c.category)));
    return ["all", ...cats];
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = chartSearch.trim().toLowerCase();
    return catalog.filter((c) => {
      const catOk = categoryFilter === "all" || c.category === categoryFilter;
      const qOk =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.name_fr || "").toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [catalog, chartSearch, categoryFilter]);

  const guideItems = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.name_fr || "").toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.guide.toLowerCase().includes(q) ||
        c.importance.toLowerCase().includes(q)
    );
  }, [catalog, guideSearch]);

  const selectedMeta = catalog.find((c) => c.id === chartType);

  const exportBuiltCsv = () => {
    if (!built?.table_data?.length) return;
    const cols = Object.keys(built.table_data[0]);
    const lines = [
      cols.join(","),
      ...built.table_data.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${chartType}_data.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const nlqExamples = useMemo(() => {
    const numCol = schema.find((c) => c.sem_type === "numeric")?.name || "sales";
    const catCol = schema.find((c) => c.sem_type === "categorical")?.name || "category";
    const dtCol = schema.find((c) => c.sem_type === "datetime")?.name;
    const examples =
      lang === "en"
        ? [
            `total ${numCol} by ${catCol}`,
            `pareto ${numCol} by ${catCol}`,
            `top 5 ${catCol} by ${numCol}`,
            `distribution of ${numCol}`,
          ]
        : [
            `total ${numCol} par ${catCol}`,
            `pareto ${numCol} par ${catCol}`,
            `top 5 ${catCol} par ${numCol}`,
            `distribution de ${numCol}`,
          ];
    if (dtCol) examples.unshift(lang === "en" ? `${numCol} over ${dtCol}` : `évolution de ${numCol} par ${dtCol}`);
    return examples.slice(0, 4);
  }, [schema, lang]);

  if (!status?.has_data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <BarChart3 className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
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
        <h1 className="text-xl font-bold tracking-tight">{t.visualize.title}</h1>
        <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
          {t.visualize.subtitle}
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="builder" className="gap-1.5">
            <BarChart3 className="h-3.5 w-3.5" />
            {t.visualize.tabs.builder}
          </TabsTrigger>
          <TabsTrigger value="guide" className="gap-1.5">
            <BookOpen className="h-3.5 w-3.5" />
            {t.visualize.tabs.guide}
          </TabsTrigger>
          <TabsTrigger value="recommender" className="gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            {t.visualize.tabs.recommender}
          </TabsTrigger>
          <TabsTrigger value="nlq" className="gap-1.5">
            <MessageSquare className="h-3.5 w-3.5" />
            {t.visualize.tabs.nlq}
          </TabsTrigger>
        </TabsList>

        {/* 1. Chart Builder (34 charts) */}
        <TabsContent value="builder">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Config Sidebar */}
            <Card className="lg:col-span-4">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">{lang === "en" ? "Chart Configuration" : "Configuration"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Search + Category Pills */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                  <Input
                    value={chartSearch}
                    onChange={(e) => setChartSearch(e.target.value)}
                    placeholder={lang === "en" ? "Search 34 chart types..." : "Chercher parmi 34 graphiques..."}
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold capitalize transition-colors"
                      style={
                        categoryFilter === cat
                          ? { backgroundColor: "var(--brand-accent)", color: "#ffffff" }
                          : { backgroundColor: "var(--surface-card-2)", color: "var(--text-muted)" }
                      }
                    >
                      {chartCategoryLabel(t, cat)}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">{t.visualize.builder.chartType}</label>
                  <Select value={chartType} onChange={(e) => setChartType(e.target.value)}>
                    {(filteredCatalog.length ? filteredCatalog : catalog).map((c) => (
                      <option key={c.id} value={c.id}>
                        {chartName(c, lang)} ({chartCategoryLabel(t, c.category)})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.visualize.builder.xAxis}</label>
                    <Select value={xCol} onChange={(e) => setXCol(e.target.value)}>
                      <option value="">{t.shared.none}</option>
                      {schema.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.visualize.builder.yAxis}</label>
                    <Select value={yCol} onChange={(e) => setYCol(e.target.value)}>
                      <option value="">{t.shared.noneCount}</option>
                      {schema.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.visualize.builder.agg}</label>
                    <Select value={aggregation} onChange={(e) => setAggregation(e.target.value)}>
                      {["sum", "mean", "median", "count", "nunique", "min", "max"].map((a) => (
                        <option key={a} value={a}>{aggLabel(t, a)}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.visualize.builder.colorBy}</label>
                    <Select value={colorCol} onChange={(e) => setColorCol(e.target.value)}>
                      <option value="">{t.shared.none}</option>
                      {schema.map((c) => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.visualize.builder.sizeBy}</label>
                    <Select value={sizeCol} onChange={(e) => setSizeCol(e.target.value)}>
                      <option value="">{t.shared.none}</option>
                      {schema.filter((c) => c.sem_type === "numeric").map((c) => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.shared.sortLabel}</label>
                    <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                      <option value="none">{t.shared.sort.none}</option>
                      <option value="y_desc">{t.shared.sort.y_desc}</option>
                      <option value="y_asc">{t.shared.sort.y_asc}</option>
                      <option value="x_asc">{t.shared.sort.x_asc}</option>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">{t.shared.topN}</label>
                    <Input type="number" min="1" max="100" value={topN} onChange={(e) => setTopN(e.target.value)} />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">{t.visualize.builder.chartTitle}</label>
                  <Input
                    value={chartTitle}
                    onChange={(e) => setChartTitle(e.target.value)}
                    placeholder={lang === "en" ? "Optional custom title" : "Titre personnalisé (optionnel)"}
                  />
                </div>

                <Button
                  className="w-full"
                  onClick={() => runBuildChart()}
                  disabled={building}
                  style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                >
                  {building ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                  {t.visualize.builder.render}
                </Button>
              </CardContent>
            </Card>

            {/* Right: Render + Guide + Underlying Table */}
            <div className="lg:col-span-8 space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-base">{chartName(selectedMeta, lang) || chartType}</CardTitle>
                    <CardDescription>{dataNeededLabel(selectedMeta?.dataNeeded, lang)}</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    {built?.table_data?.length ? (
                      <Button size="sm" variant="outline" onClick={exportBuiltCsv} className="gap-1.5">
                        <Download className="h-3.5 w-3.5" />
                        CSV
                      </Button>
                    ) : null}
                    {built?.spec && (
                      <Button
                        size="sm"
                        onClick={() => handlePinSpec(built.spec)}
                        className="gap-1.5"
                        style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                      >
                        <Pin className="h-3.5 w-3.5" />
                        {t.common.pinToDashboard}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {building && !built ? (
                    <div className="flex h-[380px] items-center justify-center">
                      <Loader2 className="h-7 w-7 animate-spin" style={{ color: "var(--brand-accent)" }} />
                    </div>
                  ) : built?.plotly_json ? (
                    <PlotlyChart figure={built.plotly_json} height={410} />
                  ) : (
                    <div className="py-16 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                      {lang === "en"
                        ? "Select X/Y columns on the left to build your visualization."
                        : "Choisissez les colonnes X/Y à gauche pour construire votre visualisation."}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Selected Chart Guide & Importance */}
              {selectedMeta && (
                <Card>
                  <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 text-xs">
                    <div>
                      <div className="font-semibold mb-1" style={{ color: "var(--brand-accent)" }}>
                        {lang === "en" ? "When to use" : "Quand utiliser :"} {chartName(selectedMeta, lang)}
                      </div>
                      <p className="leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        {chartText(selectedMeta, "guide", lang)}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold mb-1 text-emerald-500">
                        {lang === "en" ? "Analytical Importance" : "Intérêt analytique"}
                      </div>
                      <p className="leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        {chartText(selectedMeta, "importance", lang)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Underlying Aggregated Data Table */}
              {built?.table_data && built.table_data.length > 0 && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm">
                      {lang === "en" ? "Underlying Aggregated Data" : "Données Agrégées Sous-Jacentes"} ({built.table_data.length} {t.common.rows})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {Object.keys(built.table_data[0]).map((k) => (
                            <TableHead key={k}>{k}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {built.table_data.slice(0, 12).map((row, idx) => (
                          <TableRow key={idx}>
                            {Object.keys(built.table_data[0]).map((k) => (
                              <TableCell key={k} className="font-mono text-[11px]">
                                {row[k] === null || row[k] === undefined ? "—" : String(row[k])}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* 2. Chart Guide & Importance (34 charts) */}
        <TabsContent value="guide" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-72">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
              <Input
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder={lang === "en" ? "Search chart guide..." : "Rechercher dans le guide..."}
                className="pl-8 text-xs"
              />
            </div>
            <Badge variant="secondary">{guideItems.length} / {catalog.length} {t.shared.charts}</Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {guideItems.map((item) => (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm">{chartName(item, lang)}</CardTitle>
                    <Badge variant="outline" className="text-[10px]">{chartCategoryLabel(t, item.category)}</Badge>
                  </div>
                  <CardDescription className="font-mono text-[10px]">{dataNeededLabel(item.dataNeeded, lang)}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  <p style={{ color: "var(--text-muted)" }}>{chartText(item, "guide", lang)}</p>
                  <div className="rounded-lg p-2.5 text-[11px]" style={{ backgroundColor: "var(--surface-card-2)" }}>
                    <strong className="text-emerald-500">{lang === "en" ? "Importance:" : "Intérêt :"}</strong> {chartText(item, "importance", lang)}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setChartType(item.id);
                      setActiveTab("builder");
                      runBuildChart({
                        chart_type: item.id,
                        x: xCol || null,
                        y: yCol || null,
                        color: colorCol || null,
                        aggregation,
                      });
                    }}
                  >
                    {lang === "en" ? "Use in Builder" : "Utiliser ce graphique"}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 3. Smart Recommender */}
        <TabsContent value="recommender" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t.visualize.recommender.selectCols}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {schema.map((col) => {
                  const selected = recCols.includes(col.name);
                  return (
                    <button
                      key={col.name}
                      type="button"
                      onClick={() => {
                        setRecCols((prev) =>
                          prev.includes(col.name)
                            ? prev.filter((c) => c !== col.name)
                            : prev.length < 3
                            ? [...prev, col.name]
                            : [...prev.slice(1), col.name]
                        );
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs font-medium transition-all"
                      style={
                        selected
                          ? { backgroundColor: "var(--brand-accent)", borderColor: "var(--brand-accent)", color: "#ffffff" }
                          : { backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }
                      }
                    >
                      {col.name} <span className="opacity-65 text-[10px]">({semTypeLabel(t, col.sem_type)})</span>
                    </button>
                  );
                })}
              </div>

              <Button
                disabled={recCols.length === 0 || loadingRecs}
                onClick={async () => {
                  setLoadingRecs(true);
                  try {
                    const r = await api.recommendCharts(recCols);
                    setRecs(r);
                  } catch (e: any) {
                    notify(e.message || (lang === "en" ? "Recommendation failed" : "Échec des recommandations"), "error");
                  } finally {
                    setLoadingRecs(false);
                  }
                }}
                style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
              >
                {loadingRecs ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Sparkles className="h-4 w-4 mr-1.5" />}
                {t.visualize.recommender.generate}
              </Button>
            </CardContent>
          </Card>

          {recs.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {t.visualize.recommender.noRecs}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {recs.map((rec, idx) => (
                <Card key={idx}>
                  <CardHeader className="flex flex-row items-start justify-between pb-2">
                    <div>
                      <CardTitle className="text-sm">{rec.title}</CardTitle>
                      <CardDescription>{rec.reason}</CardDescription>
                    </div>
                    <Badge variant="success" className="font-mono">
                      {rec.score}/100
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <PlotlyChart figure={rec.plotly_json} height={280} />
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setChartType(rec.spec.chart_type || rec.chart_type);
                          if (rec.spec.x) setXCol(rec.spec.x);
                          if (rec.spec.y) setYCol(rec.spec.y);
                          if (rec.spec.color) setColorCol(rec.spec.color);
                          setActiveTab("builder");
                          runBuildChart(rec.spec);
                        }}
                      >
                        {lang === "en" ? "Open in Builder" : "Ouvrir dans le créateur"}
                      </Button>
                      <Button size="sm" onClick={() => handlePinSpec(rec.spec)} className="gap-1">
                        <Pin className="h-3.5 w-3.5" />
                        {t.common.pinToDashboard}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 4. Natural Language Query */}
        <TabsContent value="nlq" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Wand2 className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
                {t.visualize.tabs.nlq}
              </CardTitle>
              <CardDescription>
                {lang === "en"
                  ? "Describe what you want to see in plain English or French (works offline + optional LLM fallback)."
                  : "Décrivez votre analyse en français ou en anglais (moteur hors-ligne + LLM optionnel)."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={nlqQuery}
                  onChange={(e) => setNlqQuery(e.target.value)}
                  placeholder={t.visualize.nlq.placeholder}
                  onKeyDown={async (e) => {
                    if (e.key === "Enter" && nlqQuery.trim()) {
                      setRunningNlq(true);
                      try {
                        setNlqRes(await api.runNLQ(nlqQuery));
                      } catch (err: any) {
                        notify(err.message || (lang === "en" ? "NLQ failed" : "Échec de la requête NLQ"), "error");
                      } finally {
                        setRunningNlq(false);
                      }
                    }
                  }}
                />
                <Button
                  disabled={!nlqQuery.trim() || runningNlq}
                  onClick={async () => {
                    setRunningNlq(true);
                    try {
                      setNlqRes(await api.runNLQ(nlqQuery));
                    } catch (err: any) {
                      notify(err.message || (lang === "en" ? "NLQ failed" : "Échec de la requête NLQ"), "error");
                    } finally {
                      setRunningNlq(false);
                    }
                  }}
                  style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                >
                  {runningNlq ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                  {t.visualize.nlq.run}
                </Button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {nlqExamples.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={async () => {
                      setNlqQuery(ex);
                      setRunningNlq(true);
                      try {
                        setNlqRes(await api.runNLQ(ex));
                      } finally {
                        setRunningNlq(false);
                      }
                    }}
                    className="rounded-md border px-2.5 py-1 text-[11px] hover:bg-zinc-500/10"
                    style={{ borderColor: "var(--surface-line)" }}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {nlqRes && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm">{nlqRes.explanation || t.visualize.nlq.explanation}</CardTitle>
                  <CardDescription>
                    {t.visualize.nlq.provider}: {nlqRes.provider || "offline_rules"}
                  </CardDescription>
                </div>
                {nlqRes.success && nlqRes.spec && (
                  <Button size="sm" onClick={() => handlePinSpec(nlqRes.spec!)} className="gap-1.5">
                    <Pin className="h-3.5 w-3.5" />
                    {t.common.pinToDashboard}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {nlqRes.success && nlqRes.plotly_json ? (
                  <PlotlyChart figure={nlqRes.plotly_json} height={380} />
                ) : (
                  <div className="text-xs text-rose-500">{nlqRes.error || (lang === "en" ? "Could not parse query." : "Requête non comprise.")}</div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
