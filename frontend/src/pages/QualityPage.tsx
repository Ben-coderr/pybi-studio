import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle,
  Copy,
  BarChart,
  ArrowRight,
  Sparkles,
  Zap,
  Search,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { Input } from "@/components/ui/Input";
import { api, QualityReport } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";
import type { PageId } from "@/components/Sidebar";

interface QualityPageProps {
  lang: Language;
  onNavigate: (page: PageId) => void;
  onRecipeUpdated: () => void;
}

export function QualityPage({ lang, onNavigate, onRecipeUpdated }: QualityPageProps) {
  const t = translations[lang];

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<QualityReport | null>(null);
  const [applyingFix, setApplyingFix] = useState<string | null>(null);
  const [columnSearch, setColumnSearch] = useState("");

  const fetchQuality = async () => {
    try {
      setLoading(true);
      const data = await api.getQuality();
      setReport(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuality();
  }, []);

  const handleApplyFix = async (s: any) => {
    try {
      setApplyingFix(s.id);
      const action = s.action_params || {};
      const op = action.op || s.action_type || "drop_na";
      const rawParams = action.params !== undefined ? action.params : action;
      const { op: _, description: __, ...params } = rawParams;

      await api.addStep(
        op,
        params,
        s.action_params?.description || s.title || `Apply fix: ${op}`
      );
      onRecipeUpdated();
      await fetchQuality();
    } catch (err: any) {
      alert(`Failed to apply fix: ${err.message}`);
    } finally {
      setApplyingFix(null);
    }
  };

  if (!report && !loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 p-12 text-center dark:border-zinc-800">
        <ShieldCheck className="mb-3 h-10 w-10 text-zinc-400" />
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {t.common.noData}
        </h3>
        <p className="mt-1 text-xs text-zinc-500">{t.common.loadPrompt}</p>
        <Button size="sm" variant="outline" className="mt-4 text-xs" onClick={() => onNavigate("home")}>
          Go to Samples
        </Button>
      </div>
    );
  }

  const getScoreColor = (score: number) => {
    if (score >= 85) return "#10b981"; // emerald-500
    if (score >= 65) return "#f59e0b"; // amber-500
    return "#f43f5e"; // rose-500
  };

  const getScoreBadge = (score: number) => {
    if (score >= 85) return <Badge variant="success">Excellent</Badge>;
    if (score >= 65) return <Badge variant="warning">Moderate</Badge>;
    return <Badge variant="destructive">Action Required</Badge>;
  };

  const filteredColumns = report
    ? report.column_details.filter((c) =>
        c.name.toLowerCase().includes(columnSearch.toLowerCase())
      )
    : [];

  return (
    <div className="space-y-6 pb-12">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.quality.title}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t.quality.subtitle}
          </p>
        </div>
        <Button size="sm" variant="outline" className="text-xs h-8" onClick={() => onNavigate("prepare")}>
          <span>View Pipeline Recipe</span>
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      </div>

      {report && (
        <>
          {/* Health Score Overview Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* Main Circular Health Gauge */}
            <Card className="col-span-1 lg:col-span-1 flex flex-col items-center justify-center p-4 bg-white dark:bg-zinc-900 shadow-xs border-zinc-200 dark:border-zinc-800">
              <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                Health Index
              </span>

              {/* Circular SVG Gauge */}
              <div className="relative mt-2 flex items-center justify-center">
                <svg className="h-28 w-28 -rotate-90 transform">
                  <circle
                    cx="56"
                    cy="56"
                    r="46"
                    className="stroke-zinc-100 dark:stroke-zinc-800"
                    strokeWidth="9"
                    fill="transparent"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r="46"
                    stroke={getScoreColor(report.health_score)}
                    strokeWidth="9"
                    fill="transparent"
                    strokeDasharray="289"
                    strokeDashoffset={289 - (289 * report.health_score) / 100}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100">
                    {report.health_score}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">/ 100</span>
                </div>
              </div>

              <div className="mt-2">{getScoreBadge(report.health_score)}</div>
            </Card>

            {/* Completeness */}
            <Card className="p-4 flex flex-col justify-between shadow-xs">
              <div>
                <span className="text-xs text-zinc-500 font-medium">{t.quality.completeness}</span>
                <div className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {report.completeness_score}%
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Non-null cell population across dataset
                </p>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-500"
                  style={{ width: `${report.completeness_score}%` }}
                />
              </div>
            </Card>

            {/* Uniqueness */}
            <Card className="p-4 flex flex-col justify-between shadow-xs">
              <div>
                <span className="text-xs text-zinc-500 font-medium">{t.quality.uniqueness}</span>
                <div className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {report.uniqueness_score}%
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Distinct record ratio
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 font-mono">
                <span>{report.duplicate_rows} duplicate rows</span>
              </div>
            </Card>

            {/* Validity */}
            <Card className="p-4 flex flex-col justify-between shadow-xs">
              <div>
                <span className="text-xs text-zinc-500 font-medium">{t.quality.validity}</span>
                <div className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {report.validity_score}%
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Adherence to inferred semantic types
                </p>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-500"
                  style={{ width: `${report.validity_score}%` }}
                />
              </div>
            </Card>

            {/* Consistency */}
            <Card className="p-4 flex flex-col justify-between shadow-xs">
              <div>
                <span className="text-xs text-zinc-500 font-medium">{t.quality.consistency}</span>
                <div className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {report.consistency_score}%
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  Category casing & format uniformity
                </p>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-purple-600 rounded-full transition-all duration-500"
                  style={{ width: `${report.consistency_score}%` }}
                />
              </div>
            </Card>
          </div>

          {/* Smart Suggestions & Recommendations */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <Zap className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {t.quality.suggestionsTitle}
              </h2>
            </div>

            {report.suggestions.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {report.suggestions.map((s) => (
                  <Card
                    key={s.id}
                    className="border-l-4 border-l-amber-500 shadow-xs hover:shadow-md transition-shadow"
                  >
                    <CardHeader className="p-4 pb-2">
                      <div className="flex items-center justify-between">
                        <Badge
                          variant={
                            s.severity === "high"
                              ? "destructive"
                              : s.severity === "medium"
                              ? "warning"
                              : "secondary"
                          }
                          className="text-[10px] uppercase font-semibold"
                        >
                          {s.severity}
                        </Badge>
                        <span className="text-[10px] font-mono text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                          {s.action_params.op}
                        </span>
                      </div>
                      <CardTitle className="text-xs mt-2">{s.title}</CardTitle>
                      <CardDescription className="text-[11px] leading-relaxed mt-1">
                        {s.message}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                      <Button
                        size="sm"
                        variant="default"
                        className="w-full text-xs h-7 shadow-xs"
                        disabled={applyingFix === s.id}
                        onClick={() => handleApplyFix(s)}
                      >
                        {applyingFix === s.id ? t.common.loading : t.quality.applyFix}
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="flex items-center space-x-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle className="h-4 w-4 text-emerald-600" />
                <span>{t.quality.noSuggestions}</span>
              </div>
            )}
          </div>

          {/* Missing Values Breakdown */}
          {report.columns_with_missing.length > 0 && (
            <Card className="shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">{t.quality.missingBreakdown}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.columns_with_missing.map((col) => (
                  <div key={col.column} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-zinc-800 dark:text-zinc-200">{col.column}</span>
                      <span className="text-rose-600 dark:text-rose-400 font-mono">
                        {col.count} missing ({col.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, col.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Column Quality Detail Table with Search Filter */}
          <Card className="shadow-xs">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
              <div>
                <CardTitle className="text-sm">{t.quality.columnsDetail}</CardTitle>
                <CardDescription className="text-xs">
                  {filteredColumns.length} of {report.column_details.length} columns displayed
                </CardDescription>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                <Input
                  placeholder="Filter columns..."
                  value={columnSearch}
                  onChange={(e) => setColumnSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.data.colName}</TableHead>
                    <TableHead>{t.data.semType}</TableHead>
                    <TableHead>Missing</TableHead>
                    <TableHead>Outliers (IQR)</TableHead>
                    <TableHead>Distinct</TableHead>
                    <TableHead>Summary Stats</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredColumns.map((col) => (
                    <TableRow key={col.name}>
                      <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                        {col.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] uppercase font-mono">
                          {col.sem_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {col.missing > 0 ? (
                          <span className="text-rose-600 font-medium font-mono text-xs">
                            {col.missing} ({col.pct_missing.toFixed(1)}%)
                          </span>
                        ) : (
                          <span className="text-emerald-600 font-mono text-xs">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {col.outliers > 0 ? (
                          <span className="text-amber-600 font-medium font-mono text-xs">
                            {col.outliers} ({col.pct_outliers.toFixed(1)}%)
                          </span>
                        ) : (
                          <span className="text-zinc-400 font-mono text-xs">0</span>
                        )}
                      </TableCell>
                      <TableCell className="text-zinc-600 dark:text-zinc-400 font-mono">
                        {col.unique.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 text-[10px] text-zinc-500 font-mono">
                          {Object.entries(col.stats).map(([k, v]) => (
                            <span key={k} className="bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                              {k}: {String(v)}
                            </span>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
