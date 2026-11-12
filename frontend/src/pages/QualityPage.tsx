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
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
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
      await api.addStep(
        s.action_params.op,
        s.action_params.params,
        s.action_params.description || s.title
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
    if (score >= 85) return "text-emerald-600 dark:text-emerald-400";
    if (score >= 65) return "text-amber-600 dark:text-amber-400";
    return "text-rose-600 dark:text-rose-400";
  };

  const getScoreBadge = (score: number) => {
    if (score >= 85) return <Badge variant="success">Excellent</Badge>;
    if (score >= 65) return <Badge variant="warning">Moderate</Badge>;
    return <Badge variant="destructive">Needs Action</Badge>;
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.quality.title}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t.quality.subtitle}
          </p>
        </div>
        <Button size="sm" variant="outline" className="text-xs" onClick={() => onNavigate("prepare")}>
          <span>View Recipe</span>
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      </div>

      {report && (
        <>
          {/* Health Score Overview Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* Main Health Gauge */}
            <Card className="col-span-1 lg:col-span-1 flex flex-col justify-between bg-zinc-50/50 dark:bg-zinc-900/50 border-zinc-300 dark:border-zinc-700">
              <CardHeader className="p-4 pb-2">
                <CardDescription className="text-xs uppercase font-medium tracking-wider">
                  Health Index
                </CardDescription>
                <div className="mt-2 flex items-baseline space-x-2">
                  <span className={`text-4xl font-extrabold ${getScoreColor(report.health_score)}`}>
                    {report.health_score}
                  </span>
                  <span className="text-xs text-zinc-400">/ 100</span>
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {getScoreBadge(report.health_score)}
              </CardContent>
            </Card>

            {/* Completeness */}
            <Card className="p-4 flex flex-col justify-between">
              <div>
                <span className="text-xs text-zinc-500">{t.quality.completeness}</span>
                <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {report.completeness_score}%
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{ width: `${report.completeness_score}%` }}
                />
              </div>
            </Card>

            {/* Uniqueness */}
            <Card className="p-4 flex flex-col justify-between">
              <div>
                <span className="text-xs text-zinc-500">{t.quality.uniqueness}</span>
                <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {report.uniqueness_score}%
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                <span>{report.duplicate_rows} duplicates</span>
              </div>
            </Card>

            {/* Validity */}
            <Card className="p-4 flex flex-col justify-between">
              <div>
                <span className="text-xs text-zinc-500">{t.quality.validity}</span>
                <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {report.validity_score}%
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${report.validity_score}%` }}
                />
              </div>
            </Card>

            {/* Consistency */}
            <Card className="p-4 flex flex-col justify-between">
              <div>
                <span className="text-xs text-zinc-500">{t.quality.consistency}</span>
                <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {report.consistency_score}%
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-purple-600 rounded-full"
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
                  <Card key={s.id} className="border-l-4 border-l-amber-500 shadow-sm">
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
                        <span className="text-[10px] font-mono text-zinc-400">
                          {s.action_params.op}
                        </span>
                      </div>
                      <CardTitle className="text-xs mt-2">{s.title}</CardTitle>
                      <CardDescription className="text-[11px] leading-relaxed">
                        {s.message}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 pt-2">
                      <Button
                        size="sm"
                        variant="default"
                        className="w-full text-xs h-7"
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
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">{t.quality.missingBreakdown}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.columns_with_missing.map((col) => (
                  <div key={col.column} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-zinc-800 dark:text-zinc-200">{col.column}</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        {col.count} missing ({col.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${Math.min(100, col.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Column Quality Detail Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t.quality.columnsDetail}</CardTitle>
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
                  {report.column_details.map((col) => (
                    <TableRow key={col.name}>
                      <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                        {col.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">
                          {col.sem_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {col.missing > 0 ? (
                          <span className="text-rose-600 font-medium">
                            {col.missing} ({col.pct_missing.toFixed(1)}%)
                          </span>
                        ) : (
                          <span className="text-emerald-600">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {col.outliers > 0 ? (
                          <span className="text-amber-600 font-medium">
                            {col.outliers} ({col.pct_outliers.toFixed(1)}%)
                          </span>
                        ) : (
                          <span className="text-zinc-400">0</span>
                        )}
                      </TableCell>
                      <TableCell className="text-zinc-600 dark:text-zinc-400">
                        {col.unique.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 text-[10px] text-zinc-500">
                          {Object.entries(col.stats).map(([k, v]) => (
                            <span key={k} className="bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded">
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
