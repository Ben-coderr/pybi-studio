import React, { useEffect, useState } from "react";
import {
  PieChart,
  Plus,
  Trash2,
  Download,
  Filter,
  X,
  FileSpreadsheet,
  FileCode,
  TrendingUp,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PlotlyChart } from "@/components/PlotlyChart";
import { api, DashboardData, SchemaColumn } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";
import type { PageId } from "@/components/Sidebar";

interface DashboardPageProps {
  lang: Language;
  onNavigate: (page: PageId) => void;
}

export function DashboardPage({ lang, onNavigate }: DashboardPageProps) {
  const t = translations[lang];

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [loading, setLoading] = useState(false);

  // Add KPI modal/form state
  const [showKpiForm, setShowKpiForm] = useState(false);
  const [kpiTitle, setKpiTitle] = useState("");
  const [kpiCol, setKpiCol] = useState("");
  const [kpiAgg, setKpiAgg] = useState("sum");
  const [kpiPrefix, setKpiPrefix] = useState("");
  const [kpiSuffix, setKpiSuffix] = useState("");

  // Add Filter state
  const [showFilterForm, setShowFilterForm] = useState(false);
  const [filterCol, setFilterCol] = useState("");
  const [filterType, setFilterType] = useState("equals");
  const [filterVal, setFilterVal] = useState("");

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const [dData, sData] = await Promise.all([
        api.getDashboard(),
        api.getSchema().catch(() => []),
      ]);
      setDashboard(dData);
      setSchema(sData);
      if (sData.length > 0) {
        if (!kpiCol) setKpiCol(sData[0].name);
        if (!filterCol) setFilterCol(sData[0].name);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleAddKPI = async () => {
    if (!kpiCol) return;
    try {
      await api.addKPI({
        title: kpiTitle || `${kpiAgg.toUpperCase()} of ${kpiCol}`,
        column: kpiCol,
        agg: kpiAgg,
        prefix: kpiPrefix,
        suffix: kpiSuffix,
      });
      setShowKpiForm(false);
      setKpiTitle("");
      await loadDashboard();
    } catch (err: any) {
      alert(`Error adding KPI: ${err.message}`);
    }
  };

  const handleRemoveKPI = async (idx: number) => {
    try {
      await api.removeKPI(idx);
      await loadDashboard();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleAddFilter = async () => {
    if (!filterCol || !filterVal || !dashboard) return;
    try {
      const updated = [
        ...dashboard.filters,
        {
          column: filterCol,
          filter_type: filterType,
          value: isNaN(Number(filterVal)) ? filterVal : Number(filterVal),
        },
      ];
      await api.updateFilters(updated);
      setShowFilterForm(false);
      setFilterVal("");
      await loadDashboard();
    } catch (err: any) {
      alert(`Error applying filter: ${err.message}`);
    }
  };

  const handleRemoveFilter = async (idx: number) => {
    if (!dashboard) return;
    try {
      const updated = dashboard.filters.filter((_, i) => i !== idx);
      await api.updateFilters(updated);
      await loadDashboard();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleUnpinChart = async (idx: number) => {
    try {
      await api.unpinChart(idx);
      await loadDashboard();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.dashboard.title}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t.dashboard.subtitle}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => window.open("/api/dashboard/export/html", "_blank")}
          >
            <FileCode className="mr-1.5 h-3.5 w-3.5 text-zinc-500" />
            <span>HTML Report</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => window.open("/api/dashboard/export/csv", "_blank")}
          >
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-zinc-500" />
            <span>Filtered CSV</span>
          </Button>
        </div>
      </div>

      {/* Cross Filters Bar */}
      <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/40">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center text-xs font-medium text-zinc-600 dark:text-zinc-300">
            <Filter className="mr-1.5 h-3.5 w-3.5 text-zinc-400" />
            <span>{t.dashboard.filtersTitle}:</span>
          </div>

          {dashboard?.filters.map((f, i) => (
            <Badge
              key={i}
              variant="secondary"
              className="flex items-center space-x-1.5 py-1 text-[11px]"
            >
              <span>
                {f.column} {f.filter_type} <strong>{String(f.value)}</strong>
              </span>
              <button
                onClick={() => handleRemoveFilter(i)}
                className="hover:text-rose-500"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}

          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => setShowFilterForm(!showFilterForm)}
          >
            <Plus className="mr-1 h-3 w-3" />
            Add Filter
          </Button>
        </div>

        {/* Inline Add Filter Form */}
        {showFilterForm && (
          <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-2 items-center">
            <Select
              value={filterCol}
              onChange={(e) => setFilterCol(e.target.value)}
              className="h-7 w-36 text-xs"
            >
              {schema.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-7 w-28 text-xs"
            >
              <option value="equals">equals</option>
              <option value="contains">contains</option>
              <option value="greater_than">&gt;</option>
              <option value="less_than">&lt;</option>
            </Select>

            <Input
              placeholder="Value..."
              value={filterVal}
              onChange={(e) => setFilterVal(e.target.value)}
              className="h-7 w-36 text-xs"
            />

            <Button size="sm" className="h-7 text-xs" onClick={handleAddFilter}>
              Apply Filter
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setShowFilterForm(false)}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>

      {/* KPI Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t.dashboard.kpisTitle}
          </h2>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setShowKpiForm(!showKpiForm)}
          >
            <Plus className="mr-1 h-3 w-3" />
            {t.dashboard.addKpi}
          </Button>
        </div>

        {/* Inline Add KPI Form */}
        {showKpiForm && (
          <Card className="p-4 bg-zinc-50 dark:bg-zinc-900">
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="text-[11px] font-medium text-zinc-500">Title</label>
                <Input
                  placeholder="e.g. Total Revenue"
                  value={kpiTitle}
                  onChange={(e) => setKpiTitle(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500">Column</label>
                <Select
                  value={kpiCol}
                  onChange={(e) => setKpiCol(e.target.value)}
                  className="h-8 text-xs mt-1"
                >
                  {schema.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500">Aggregation</label>
                <Select
                  value={kpiAgg}
                  onChange={(e) => setKpiAgg(e.target.value)}
                  className="h-8 text-xs mt-1"
                >
                  <option value="sum">Sum</option>
                  <option value="mean">Average</option>
                  <option value="count">Count</option>
                  <option value="min">Min</option>
                  <option value="max">Max</option>
                </Select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500">Prefix / Suffix</label>
                <div className="flex space-x-1 mt-1">
                  <Input
                    placeholder="$"
                    value={kpiPrefix}
                    onChange={(e) => setKpiPrefix(e.target.value)}
                    className="h-8 text-xs w-1/2"
                  />
                  <Input
                    placeholder="%"
                    value={kpiSuffix}
                    onChange={(e) => setKpiSuffix(e.target.value)}
                    className="h-8 text-xs w-1/2"
                  />
                </div>
              </div>
              <div className="flex space-x-2">
                <Button size="sm" className="h-8 text-xs flex-1" onClick={handleAddKPI}>
                  Save KPI
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  onClick={() => setShowKpiForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* KPI Cards Grid */}
        {dashboard?.kpis && dashboard.kpis.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {dashboard.kpis.map((kpi, idx) => (
              <Card
                key={idx}
                className="relative group p-4 flex flex-col justify-between border-l-4 border-l-zinc-900 dark:border-l-zinc-100 shadow-xs hover:shadow-md transition-all"
              >
                <button
                  onClick={() => handleRemoveKPI(idx)}
                  className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Remove KPI"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate pr-6">
                  {kpi.title}
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {kpi.formatted}
                </div>
                <div className="mt-3 flex items-center justify-between text-[10px] text-zinc-400 font-mono pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <span className="truncate max-w-[120px]">{kpi.spec.column}</span>
                  <Badge variant="secondary" className="text-[9px] uppercase font-mono px-1.5 py-0">
                    {kpi.agg}
                  </Badge>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-400 dark:border-zinc-800">
            {t.dashboard.noKpis}
          </div>
        )}
      </div>

      {/* Pinned Visualizations Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t.dashboard.chartsTitle}
          </h2>
          <Button
            size="sm"
            variant="ghost"
            className="text-xs"
            onClick={() => onNavigate("visualize")}
          >
            <span>Add More Charts</span>
          </Button>
        </div>

        {dashboard?.charts && dashboard.charts.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {dashboard.charts.map((c, idx) => (
              <Card key={idx} className="overflow-hidden">
                <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
                  <CardTitle className="text-xs font-semibold">
                    {c.spec.title || `Chart #${idx + 1}`}
                  </CardTitle>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-zinc-400 hover:text-rose-500"
                    onClick={() => handleUnpinChart(idx)}
                    title="Unpin chart"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <PlotlyChart plotlyJson={c.plotly_json} height={340} />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 p-12 text-center text-xs text-zinc-400 dark:border-zinc-800">
            <PieChart className="mb-2 h-8 w-8 text-zinc-300 dark:text-zinc-700" />
            <p>{t.dashboard.noCharts}</p>
            <Button
              size="sm"
              variant="outline"
              className="mt-3 text-xs"
              onClick={() => onNavigate("visualize")}
            >
              Explore Visualizations
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
