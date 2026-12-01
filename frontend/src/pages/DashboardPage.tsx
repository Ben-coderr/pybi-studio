import React, { useCallback, useEffect, useState } from "react";
import {
  Layers,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Copy,
  Pencil,
  Check,
  X,
  Download,
  Upload,
  Sparkles,
  FileDown,
  Filter,
  Loader2,
} from "lucide-react";
import type { DashboardData, PageId, SchemaColumn, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language, aggLabel } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

interface DashboardPageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function DashboardPage({ status, lang, onRefreshStatus, onNavigate }: DashboardPageProps) {
  const t = translations[lang];
  const { isDark, accentHex, notify } = useTheme();

  const [dash, setDash] = useState<DashboardData | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [loading, setLoading] = useState(false);

  // KPI Creator
  const [showAddKpi, setShowAddKpi] = useState(false);
  const [kpiTitle, setKpiTitle] = useState("");
  const [kpiCol, setKpiCol] = useState("(rows)");
  const [kpiAgg, setKpiAgg] = useState("sum");
  const [kpiFormat, setKpiFormat] = useState("number");
  const [kpiPrefix, setKpiPrefix] = useState("");
  const [kpiSuffix, setKpiSuffix] = useState("");

  // Rule Filter Creator
  const [ruleCol, setRuleCol] = useState("");
  const [ruleOp, setRuleOp] = useState("equals");
  const [ruleVal, setRuleVal] = useState("");

  // Inline Rename & Clear confirm
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!status?.has_data) return;
    setLoading(true);
    try {
      const [d, sch] = await Promise.all([api.getDashboard(), api.getSchema()]);
      setDash(d);
      setSchema(sch);
      if (sch.length > 0 && !ruleCol) {
        setRuleCol(sch[0].name);
      }
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to load dashboard" : "Impossible de charger le tableau de bord"), "error");
    } finally {
      setLoading(false);
    }
  }, [status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, ruleCol, notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleToggleChipFilter = async (col: string, val: string) => {
    if (!dash) return;
    const existing = dash.filters.find((f) => f.column === col && f.filter_type === "categorical_multiselect");
    const otherFilters = dash.filters.filter((f) => !(f.column === col && f.filter_type === "categorical_multiselect"));
    const curVals: string[] = Array.isArray(existing?.value) ? existing!.value.map(String) : [];
    const nextVals = curVals.includes(val) ? curVals.filter((v) => v !== val) : [...curVals, val];
    const nextFilters =
      nextVals.length > 0
        ? [...otherFilters, { column: col, filter_type: "categorical_multiselect", value: nextVals }]
        : otherFilters;
    try {
      await api.updateFilters(nextFilters);
      await loadDashboard();
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Filter update failed" : "Échec de la mise à jour du filtre"), "error");
    }
  };

  const handleAddRuleFilter = async () => {
    if (!dash || !ruleCol || !ruleVal.trim()) return;
    const nextFilters = [
      ...dash.filters,
      { column: ruleCol, filter_type: ruleOp, value: ruleVal.trim() },
    ];
    try {
      await api.updateFilters(nextFilters);
      setRuleVal("");
      await loadDashboard();
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to add rule filter" : "Impossible d'ajouter la règle"), "error");
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await api.importDashboardJson(payload);
      await onRefreshStatus();
      await loadDashboard();
      notify(
        lang === "en"
          ? `Loaded dashboard "${res.name}" (${res.kpis_count} KPIs, ${res.charts_count} charts)`
          : `Tableau de bord « ${res.name} » chargé (${res.kpis_count} KPI, ${res.charts_count} graphiques)`,
        "success"
      );
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Invalid .pybi.json file" : "Fichier .pybi.json invalide"), "error");
    }
  };

  if (!status?.has_data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Layers className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
          <h2 className="text-base font-semibold">{t.common.noData}</h2>
          <Button className="mt-4" variant="outline" onClick={() => onNavigate("home")}>
            {t.shared.loadDataset}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const htmlExportUrl = `/api/dashboard/export/html?dark=${isDark}&accent=${encodeURIComponent(accentHex)}`;

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.dashboard.title}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t.dashboard.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={async () => {
              await api.generateStarterDashboard();
              await onRefreshStatus();
              await loadDashboard();
              notify(lang === "en" ? "Starter KPIs & charts generated." : "Tableau de démarrage généré.", "success");
            }}
            className="gap-1.5"
            style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {lang === "en" ? "Generate Starter" : "Générer Tableau"}
          </Button>

          <Button size="sm" variant="outline" onClick={() => setShowAddKpi((s) => !s)} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            {t.dashboard.addKpi}
          </Button>

          <a
            href="/api/dashboard/export/json"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-zinc-500/10"
            style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}
          >
            <Download className="h-3.5 w-3.5" />
            {lang === "en" ? "Save .pybi.json" : "Enregistrer .pybi.json"}
          </a>

          <label className="cursor-pointer">
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleImportJson(e.target.files[0]);
              }}
            />
            <span
              className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-zinc-500/10"
              style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}
            >
              <Upload className="h-3.5 w-3.5" />
              {lang === "en" ? "Load .pybi.json" : "Charger .pybi.json"}
            </span>
          </label>

          <a
            href={htmlExportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-zinc-500/10"
            style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}
          >
            <FileDown className="h-3.5 w-3.5" />
            HTML
          </a>

          <a
            href="/api/dashboard/export/csv"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-zinc-500/10"
            style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}
          >
            CSV
          </a>

          {confirmClear ? (
            <div className="flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-xs">
              <span className="text-rose-500">{lang === "en" ? "Clear?" : "Vider ?"}</span>
              <button
                type="button"
                onClick={async () => {
                  setConfirmClear(false);
                  await api.clearDashboard();
                  await onRefreshStatus();
                  await loadDashboard();
                }}
                className="rounded p-0.5 text-rose-500 hover:bg-rose-500/20"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setConfirmClear(false)} className="rounded p-0.5">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmClear(true)}
              className="text-rose-500 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Add KPI Drawer */}
      {showAddKpi && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t.dashboard.addKpi}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
            <Input
              value={kpiTitle}
              onChange={(e) => setKpiTitle(e.target.value)}
              placeholder={lang === "en" ? "KPI Title" : "Titre du KPI"}
              className="sm:col-span-2"
            />
            <Select value={kpiCol} onChange={(e) => setKpiCol(e.target.value)}>
              <option value="(rows)">{lang === "en" ? "(rows) Record Count" : "(lignes) Nombre d'enregistrements"}</option>
              {schema.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select value={kpiAgg} onChange={(e) => setKpiAgg(e.target.value)}>
              {["count", "sum", "mean", "median", "std", "min", "max", "distinct"].map((a) => (
                <option key={a} value={a}>{aggLabel(t, a)}</option>
              ))}
            </Select>
            <Select value={kpiFormat} onChange={(e) => setKpiFormat(e.target.value)}>
              {["number", "integer", "currency", "percent"].map((f) => (
                <option key={f} value={f}>{t.dashboard.formats[f] ?? f}</option>
              ))}
            </Select>
            <div className="flex gap-1.5">
              <Input value={kpiPrefix} onChange={(e) => setKpiPrefix(e.target.value)} placeholder={lang === "en" ? "Prefix" : "Préfixe"} className="w-16" />
              <Input value={kpiSuffix} onChange={(e) => setKpiSuffix(e.target.value)} placeholder={lang === "en" ? "Suffix" : "Suffixe"} className="w-16" />
              <Button
                size="sm"
                onClick={async () => {
                  await api.addKPI({
                    title: kpiTitle.trim() || `${kpiAgg.toUpperCase()} ${kpiCol}`,
                    column: kpiCol,
                    agg: kpiCol === "(rows)" ? "count" : kpiAgg,
                    format_str: kpiFormat,
                    prefix: kpiPrefix,
                    suffix: kpiSuffix,
                  });
                  setKpiTitle("");
                  setShowAddKpi(false);
                  await onRefreshStatus();
                  await loadDashboard();
                }}
              >
                {lang === "en" ? "Add" : "Ajouter"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Global Cross-Filters */}
      {dash && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
              <CardTitle className="text-sm">{t.dashboard.filtersTitle}</CardTitle>
              <Badge variant="secondary" className="font-mono text-[11px]">
                {dash.filtered_rows.toLocaleString()} / {dash.total_rows.toLocaleString()} {t.common.rows}
              </Badge>
            </div>
            {dash.filters.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await api.updateFilters([]);
                  await loadDashboard();
                }}
                className="h-7 text-xs text-rose-500"
              >
                {lang === "en" ? "Clear All Filters" : "Effacer tous les filtres"} ({dash.filters.length})
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            {/* Chip Cross-Filters */}
            {dash.filter_options.length > 0 && (
              <div className="flex flex-wrap gap-4">
                {dash.filter_options.map((opt) => {
                  const activeSpec = dash.filters.find(
                    (f) => f.column === opt.column && f.filter_type === "categorical_multiselect"
                  );
                  const activeSet = new Set(Array.isArray(activeSpec?.value) ? activeSpec!.value.map(String) : []);
                  return (
                    <div key={opt.column} className="space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                        {opt.column}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {opt.values.slice(0, 8).map((val) => {
                          const isSelected = activeSet.has(val);
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => handleToggleChipFilter(opt.column, val)}
                              className="rounded-md border px-2 py-0.5 text-[11px] font-medium transition-all"
                              style={
                                isSelected
                                  ? { backgroundColor: "var(--brand-accent)", borderColor: "var(--brand-accent)", color: "#ffffff" }
                                  : { backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }
                              }
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Custom Rule Filter Row */}
            <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: "var(--surface-line)" }}>
              <Select value={ruleCol} onChange={(e) => setRuleCol(e.target.value)} className="h-8 w-40 text-xs">
                {schema.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </Select>
              <Select value={ruleOp} onChange={(e) => setRuleOp(e.target.value)} className="h-8 w-36 text-xs">
                {Object.entries(t.dashboard.ruleOps).map(([op, label]) => (
                  <option key={op} value={op}>
                    {label}
                  </option>
                ))}
              </Select>
              <Input
                value={ruleVal}
                onChange={(e) => setRuleVal(e.target.value)}
                placeholder={lang === "en" ? "Value..." : "Valeur..."}
                className="h-8 w-40 text-xs"
              />
              <Button size="sm" variant="outline" onClick={handleAddRuleFilter} disabled={!ruleVal.trim()} className="h-8">
                <Plus className="h-3.5 w-3.5 mr-1" /> {lang === "en" ? "Add Rule" : "Ajouter la règle"}
              </Button>

              {dash.filters
                .filter((f) => f.filter_type !== "categorical_multiselect")
                .map((f, idx) => (
                  <Badge key={`${f.column}-${idx}`} variant="outline" className="gap-1.5 text-[11px]">
                    <span>
                      {f.column} {t.dashboard.ruleOps[f.filter_type] ?? f.filter_type} {String(f.value)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = dash.filters.filter((item) => item !== f);
                        await api.updateFilters(next);
                        await loadDashboard();
                      }}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPIs Grid */}
      {loading && !dash ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand-accent)" }} />
        </div>
      ) : (
        dash && (
          <>
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold">{t.dashboard.kpisTitle}</h2>
              {dash.kpis.length === 0 ? (
                <Card>
                  <CardContent className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                    {t.dashboard.noKpis}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {dash.kpis.map((kpi, idx) => (
                    <Card key={idx} className="relative">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                            {kpi.title}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.removeKPI(idx);
                              await onRefreshStatus();
                              await loadDashboard();
                            }}
                            className="rounded p-1 opacity-50 hover:text-rose-500 hover:opacity-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-1.5 font-mono text-2xl font-bold" style={{ color: "var(--brand-accent)" }}>
                          {kpi.formatted}
                        </div>
                        <div className="mt-1 text-[10px] font-mono uppercase" style={{ color: "var(--text-muted)" }}>
                          {aggLabel(t, kpi.agg)} ({kpi.spec.column})
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Charts Grid */}
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold">{t.dashboard.chartsTitle}</h2>
              {dash.charts.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-10 text-center">
                    <p className="text-xs max-w-md" style={{ color: "var(--text-muted)" }}>
                      {t.dashboard.noCharts}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <Button
                        size="sm"
                        onClick={async () => {
                          await api.generateStarterDashboard();
                          await onRefreshStatus();
                          await loadDashboard();
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5 mr-1.5" /> {lang === "en" ? "Generate Starter" : "Générer Tableau"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => onNavigate("visualize")}>
                        {lang === "en" ? "Open Visualizations" : "Ouvrir les visualisations"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {dash.charts.map((c, idx) => {
                    const isEditing = editingIdx === idx;
                    const title = c.spec?.title || (lang === "en" ? `${c.spec?.chart_type} Chart` : `Graphique ${c.spec?.chart_type}`);
                    return (
                      <Card key={c.spec?.id || idx}>
                        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
                          {isEditing ? (
                            <div className="flex flex-1 items-center gap-1.5">
                              <Input
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                className="h-7 text-xs"
                              />
                              <Button
                                size="sm"
                                className="h-7 px-2"
                                onClick={async () => {
                                  await api.renameDashboardChart(idx, editingTitle);
                                  setEditingIdx(null);
                                  await loadDashboard();
                                }}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditingIdx(null)}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0">
                                <CardTitle className="truncate text-sm">{title}</CardTitle>
                                <CardDescription className="font-mono text-[10px]">{c.spec?.chart_type}</CardDescription>
                              </div>
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={async () => {
                                    await api.moveDashboardChart(idx, -1);
                                    await loadDashboard();
                                  }}
                                  className="rounded p-1.5 hover:bg-zinc-500/10 disabled:opacity-25"
                                  title={lang === "en" ? "Move left" : "Déplacer à gauche"}
                                >
                                  <ArrowLeft className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === dash.charts.length - 1}
                                  onClick={async () => {
                                    await api.moveDashboardChart(idx, 1);
                                    await loadDashboard();
                                  }}
                                  className="rounded p-1.5 hover:bg-zinc-500/10 disabled:opacity-25"
                                  title={lang === "en" ? "Move right" : "Déplacer à droite"}
                                >
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingIdx(idx);
                                    setEditingTitle(title);
                                  }}
                                  className="rounded p-1.5 hover:bg-zinc-500/10"
                                  title={lang === "en" ? "Rename" : "Renommer"}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.duplicateDashboardChart(idx);
                                    await onRefreshStatus();
                                    await loadDashboard();
                                  }}
                                  className="rounded p-1.5 hover:bg-zinc-500/10"
                                  title={lang === "en" ? "Duplicate" : "Dupliquer"}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.unpinChart(idx);
                                    await onRefreshStatus();
                                    await loadDashboard();
                                  }}
                                  className="rounded p-1.5 text-rose-500 hover:bg-rose-500/10"
                                  title={lang === "en" ? "Unpin" : "Désépingler"}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </CardHeader>
                        <CardContent>
                          <PlotlyChart figure={c.plotly_json} height={320} />
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )
      )}
    </div>
  );
}
