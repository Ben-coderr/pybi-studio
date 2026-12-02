import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Wrench,
  Search,
  Loader2,
  ArrowRight,
} from "lucide-react";
import type { PageId, QualityReport, QualitySuggestion, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language, semTypeLabel } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";

interface QualityPageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

const fmt = (v: unknown) =>
  typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : String(v ?? "");
const SEVERITY_FR: Record<string, string> = { high: "élevée", medium: "moyenne", low: "faible" };

/** French wording for a quality suggestion; the backend only sends English text. */
function suggestionText(s: QualitySuggestion, lang: Language): { title: string; message: string; severity: string } {
  if (lang === "en") return { title: s.title || s.issue_type, message: s.message, severity: s.severity };
  const k = s.kwargs || {};
  const p = (s.action_params || {}) as Record<string, any>;
  const col = `'${k.column ?? s.column ?? ""}'`;
  const n = Number(k.count ?? 0);
  const pl = n > 1 ? "s" : "";
  let title = s.title;
  let message = s.message;
  switch (s.issue_type) {
    case "duplicates":
      title = `Supprimer ${fmt(n)} ligne${pl} en double`;
      message = `${fmt(n)} enregistrement${pl} identique${pl} trouvé${pl} (${fmt(k.pct)} % du jeu de données).`;
      break;
    case "casing":
      title = `Uniformiser la casse dans ${col}`;
      message = `${fmt(k.extra)} variante${Number(k.extra) > 1 ? "s" : ""} ne diffèrent que par la casse ou les espaces.`;
      break;
    case "constant":
      title = `Supprimer la colonne constante ${col}`;
      message = `La colonne ${col} ne contient qu'une seule valeur.`;
      break;
    case "missing":
      if (s.action_type === "drop_columns" || p.op === "drop_columns") {
        title = `Supprimer la colonne peu remplie ${col}`;
        message = `${fmt(k.pct)} % des valeurs de ${col} sont manquantes.`;
      } else if (p.strategy === "median") {
        title = `Remplacer les valeurs manquantes de ${col} par la médiane (${fmt(k.val)})`;
        message = `${fmt(n)} valeur${pl} numérique${pl} manquante${pl} dans ${col}.`;
      } else if (p.strategy === "mode") {
        title = `Remplacer les valeurs manquantes de ${col} par la valeur la plus fréquente ('${k.val}')`;
        message = `${fmt(n)} valeur${pl} manquante${pl} dans ${col}.`;
      } else {
        title = `Supprimer les lignes sans ${col}`;
        message = `${fmt(n)} ligne${pl} sans valeur dans ${col}.`;
      }
      break;
    case "outliers":
      title = `Écrêter ${fmt(n)} valeur${pl} extrême${pl} dans ${col}`;
      message =
        `${fmt(n)} valeur${pl} hors de la plage attendue [${fmt(k.lower)} ; ${fmt(k.upper)}]. ` +
        "Vérifiez qu'il s'agit d'erreurs avant d'écrêter : de vraies valeurs extrêmes (grosses commandes, produits haut de gamme) sont informatives.";
      break;
  }
  return { title, message, severity: SEVERITY_FR[s.severity] ?? s.severity };
}

export function QualityPage({ status, lang, onRefreshStatus, onNavigate }: QualityPageProps) {
  const t = translations[lang];
  const { accentHex, notify } = useTheme();
  const [report, setReport] = useState<QualityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [colSearch, setColSearch] = useState("");

  const fetchQuality = useCallback(async () => {
    if (!status?.has_data) return;
    setLoading(true);
    try {
      const q = await api.getQuality();
      setReport(q);
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to evaluate data quality" : "Impossible d'évaluer la qualité des données"), "error");
    } finally {
      setLoading(false);
    }
  }, [status?.has_data, status?.dataset_name, status?.recipe_steps, status?.use_cleaned, notify]);

  useEffect(() => {
    fetchQuality();
  }, [fetchQuality]);

  const handleApplyFix = async (suggestion: QualitySuggestion) => {
    setApplyingId(suggestion.id);
    try {
      const op = suggestion.action_params?.op || suggestion.action_type;
      const params = suggestion.action_params?.params || suggestion.action_params || {};
      await api.addStep(op, params, suggestion.title || suggestion.issue_type);
      await onRefreshStatus();
      await fetchQuality();
      notify(lang === "en" ? `Fix applied: ${suggestion.title}` : `Correctif appliqué : ${suggestionText(suggestion, lang).title}`, "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to apply fix" : "Impossible d'appliquer le correctif"), "error");
    } finally {
      setApplyingId(null);
    }
  };

  const filteredDetails = useMemo(() => {
    if (!report?.column_details) return [];
    const q = colSearch.trim().toLowerCase();
    if (!q) return report.column_details;
    return report.column_details.filter(
      (c) => c.name.toLowerCase().includes(q) || c.sem_type.toLowerCase().includes(q)
    );
  }, [report, colSearch]);

  if (!status?.has_data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <ShieldCheck className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
          <h2 className="text-base font-semibold">{t.common.noData}</h2>
          <Button className="mt-4" variant="outline" onClick={() => onNavigate("home")}>
            {t.shared.loadDataset}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const score = report ? Math.round(report.health_score) : 0;
  const strokeColor = score >= 85 ? "#10b981" : score >= 65 ? "#f59e0b" : "#f43f5e";
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.quality.title}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t.quality.subtitle}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigate("prepare")} className="gap-1.5">
          <Wrench className="h-3.5 w-3.5" />
          {t.nav.prepare}
          <ArrowRight className="h-3 w-3" />
        </Button>
      </div>

      {loading && !report ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin" style={{ color: "var(--brand-accent)" }} />
        </div>
      ) : (
        report && (
          <>
            {/* Health Gauge + Sub-scores */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-4 flex flex-col items-center justify-center p-6 text-center">
                <div className="relative flex h-36 w-36 items-center justify-center">
                  <svg className="h-36 w-36 -rotate-90" viewBox="0 0 128 128">
                    <circle
                      cx="64"
                      cy="64"
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="10"
                      className="text-zinc-500/15"
                    />
                    <circle
                      cx="64"
                      cy="64"
                      r={radius}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="font-mono text-3xl font-bold">{score}</span>
                    <span className="text-[10px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                      / 100
                    </span>
                  </div>
                </div>
                <div className="mt-2 text-sm font-semibold">{t.quality.healthScore}</div>
                <div className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                  {report.total_rows.toLocaleString()} {t.common.rows} · {report.total_cols} {t.common.cols}
                </div>
              </Card>

              <div className="lg:col-span-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: t.quality.completeness, val: `${Math.round(report.completeness_score)}%`, sub: lang === "en" ? `${report.total_missing} missing cells (${report.pct_missing.toFixed(1)}%)` : `${report.total_missing} cellules manquantes (${report.pct_missing.toFixed(1)} %)` },
                  { label: t.quality.uniqueness, val: `${Math.round(report.uniqueness_score)}%`, sub: `${report.duplicate_rows} ${t.quality.duplicateRows.toLowerCase()}` },
                  { label: t.quality.validity, val: `${Math.round(report.validity_score)}%`, sub: (lang === "en" ? "Schema & numeric bounds" : "Schéma & bornes numériques") },
                  { label: t.quality.consistency, val: `${Math.round(report.consistency_score)}%`, sub: (lang === "en" ? "Casing, whitespace & spread" : "Casse, espaces & dispersion") },
                  { label: t.quality.duplicateRows, val: report.duplicate_rows.toLocaleString(), sub: lang === "en" ? `${report.pct_duplicates.toFixed(1)}% of rows` : `${report.pct_duplicates.toFixed(1)} % des lignes` },
                  { label: lang === "en" ? "Total Cells" : "Cellules totales", val: report.total_cells.toLocaleString(), sub: `${report.suggestions.length} suggestions` },
                ].map((m) => (
                  <Card key={m.label}>
                    <CardContent className="p-4">
                      <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                        {m.label}
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold">{m.val}</div>
                      <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {m.sub}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Smart Fixes + Missing Breakdown */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
                    {t.quality.suggestionsTitle}
                  </CardTitle>
                  <CardDescription>{t.quality.suggestionsSubtitle}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {report.suggestions.length === 0 ? (
                    <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                      <span>{t.quality.noSuggestions}</span>
                    </div>
                  ) : (
                    report.suggestions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                          backgroundColor: "var(--surface-card-2)",
                          borderColor: "var(--surface-line)",
                        }}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <AlertTriangle
                              className={`h-3.5 w-3.5 ${
                                s.severity === "high" ? "text-rose-500" : s.severity === "medium" ? "text-amber-500" : "text-sky-500"
                              }`}
                            />
                            <span className="text-xs font-semibold">{suggestionText(s, lang).title}</span>
                            {s.column && (
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {s.column}
                              </Badge>
                            )}
                            <Badge variant={s.severity === "high" ? "destructive" : s.severity === "medium" ? "warning" : "secondary"} className="text-[10px] uppercase">
                              {suggestionText(s, lang).severity}
                            </Badge>
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                            {suggestionText(s, lang).message}
                          </p>
                        </div>

                        <Button
                          size="sm"
                          disabled={applyingId !== null}
                          onClick={() => handleApplyFix(s)}
                          className="flex-shrink-0 gap-1.5"
                          style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                        >
                          {applyingId === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wrench className="h-3.5 w-3.5" />}
                          {t.quality.applyFix}
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">{t.quality.missingBreakdown}</CardTitle>
                </CardHeader>
                <CardContent>
                  {report.columns_with_missing.length === 0 ? (
                    <div className="flex h-48 flex-col items-center justify-center text-center text-xs" style={{ color: "var(--text-muted)" }}>
                      <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500" />
                      {lang === "en" ? "Zero missing values across all columns." : "Aucune valeur manquante dans le jeu."}
                    </div>
                  ) : (
                    <PlotlyChart
                      height={260}
                      data={[
                        {
                          type: "bar",
                          orientation: "h",
                          y: report.columns_with_missing.slice(0, 12).map((c) => c.column),
                          x: report.columns_with_missing.slice(0, 12).map((c) => c.pct),
                          marker: { color: accentHex },
                          text: report.columns_with_missing.slice(0, 12).map((c) => `${c.count} (${c.pct.toFixed(1)}%)`),
                          textposition: "auto",
                        },
                      ]}
                      layout={{
                        xaxis: { title: (lang === "en" ? "% Missing" : "% manquant") },
                        yaxis: { autorange: "reversed" },
                        margin: { t: 12, r: 24, b: 40, l: 110 },
                      }}
                    />
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Column Health Detail Table */}
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-base">{t.quality.columnsDetail}</CardTitle>
                <div className="relative w-56">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                  <Input
                    value={colSearch}
                    onChange={(e) => setColSearch(e.target.value)}
                    placeholder={t.common.search}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.data.colName}</TableHead>
                      <TableHead>{t.data.semType}</TableHead>
                      <TableHead>{t.data.missingValues}</TableHead>
                      <TableHead>{lang === "en" ? "Outliers (IQR)" : "Valeurs extrêmes (IQR)"}</TableHead>
                      <TableHead>{t.data.uniqueValues}</TableHead>
                      <TableHead>{lang === "en" ? "Stats Summary" : "Résumé statistique"}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDetails.map((col) => (
                      <TableRow key={col.name}>
                        <TableCell className="font-semibold">{col.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] uppercase">
                            {semTypeLabel(t, col.sem_type)}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono">
                          {col.missing} ({col.pct_missing.toFixed(1)}%)
                        </TableCell>
                        <TableCell className="font-mono">
                          {col.outliers} ({col.pct_outliers.toFixed(1)}%)
                        </TableCell>
                        <TableCell className="font-mono">{col.unique.toLocaleString()}</TableCell>
                        <TableCell className="max-w-[260px] truncate font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {col.is_constant
                            ? (lang === "en" ? "Constant value" : "Valeur constante")
                            : Object.entries(col.stats || {})
                                .map(([k, v]) => `${k}: ${v}`)
                                .join(" · ") || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )
      )}
    </div>
  );
}
