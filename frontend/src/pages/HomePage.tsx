import React, { useEffect, useState } from "react";
import {
  UploadCloud,
  Database,
  ShieldCheck,
  Wrench,
  BarChart3,
  Layers,
  Sparkles,
  BrainCircuit,
  ArrowRight,
  ShoppingBag,
  Cpu,
  GraduationCap,
  CheckCircle2,
  Circle,
  Loader2,
  ScanSearch,
  TrendingUp,
  Scale,
} from "lucide-react";
import type { PageId, QualityReport, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { HEALTH_COLOR, healthLevel, suggestionText } from "@/lib/quality";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { LogoMark } from "@/components/brand/Logo";

interface HomePageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

/** One step of the analysis path. `done` is computed from the session status. */
interface Step {
  page: PageId;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  title: string;
  desc: string;
  done: boolean;
  optional?: boolean;
}

const FILE_TYPES = ".csv,.tsv,.txt,.xlsx,.xls,.json,.parquet,.db,.sqlite,.sqlite3";

export function HomePage({ status, lang, onRefreshStatus, onNavigate }: HomePageProps) {
  const t = translations[lang];
  const h = t.home;
  const { notify } = useTheme();
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [quality, setQuality] = useState<QualityReport | null>(null);

  const hasData = !!status?.has_data;

  // The quality report drives the trust card and the "worth fixing" list.
  useEffect(() => {
    let active = true;
    if (hasData) {
      api
        .getQuality()
        .then((q) => active && setQuality(q))
        .catch(() => {});
    } else {
      setQuality(null);
    }
    return () => {
      active = false;
    };
  }, [hasData, status?.dataset_name, status?.rows, status?.recipe_steps, status?.use_cleaned]);

  const handleLoadSample = async (sampleId: string) => {
    setLoadingSample(sampleId);
    try {
      await api.loadSample(sampleId);
      await onRefreshStatus();
      notify(lang === "en" ? `Loaded ${sampleId} dataset.` : `Jeu de données ${sampleId} chargé.`, "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to load sample" : "Impossible de charger l'échantillon"), "error");
    } finally {
      setLoadingSample(null);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      await api.uploadDataset(file);
      await onRefreshStatus();
      notify(lang === "en" ? `Uploaded ${file.name}.` : `${file.name} importé.`, "success");
    } catch (e: any) {
      notify(e.message || t.shared.errors.uploadFailed, "error");
    } finally {
      setUploading(false);
    }
  };

  const samples = [
    {
      id: "sales",
      title: lang === "en" ? "Retail Sales & Profit" : "Ventes & Marges Retail",
      desc:
        lang === "en"
          ? "E-commerce orders with dates, regions, categories, discounts, returns and revenue."
          : "Commandes e-commerce avec dates, régions, catégories, remises et chiffre d'affaires.",
      rows: 2015,
      domain: lang === "en" ? "Business / BI" : "Commerce / BI",
      icon: ShoppingBag,
      color: "var(--brand-signal)",
    },
    {
      id: "sensors",
      title: lang === "en" ? "IoT Telemetry & Failures" : "Télémétrie IoT & Pannes",
      desc:
        lang === "en"
          ? "Industrial timestamps with temperature, vibration, power draw and failure labels."
          : "Relevés industriels avec température, vibration, consommation et indicateur de panne.",
      rows: 5760,
      domain: lang === "en" ? "Engineering / IoT" : "Ingénierie / IoT",
      icon: Cpu,
      color: "var(--brand-ink)",
    },
    {
      id: "students",
      title: lang === "en" ? "Student Performance" : "Performance Étudiants",
      desc:
        lang === "en"
          ? "Academic records with study hours, attendance, midterm scores and pass outcomes."
          : "Données scolaires avec heures d'étude, présence, notes et réussite finale.",
      rows: 1000,
      domain: lang === "en" ? "Education / ML" : "Éducation / ML",
      icon: GraduationCap,
      color: "var(--status-warn)",
    },
  ];

  // --- Analysis path: what is done, and what to do next -----------------------
  const issues = quality?.suggestions ?? [];
  const auditClean = quality !== null && issues.length === 0;
  const recipeSteps = status?.recipe_steps ?? 0;
  const f = h.features;
  const steps: Step[] = [
    { page: "data", icon: Database, title: f.ingestTitle, desc: f.ingestDesc, done: hasData },
    // The audit counts as handled once you have acted on it (a recipe step) or it found nothing.
    { page: "quality", icon: ShieldCheck, title: f.qualityTitle, desc: f.qualityDesc, done: recipeSteps > 0 || auditClean },
    { page: "prepare", icon: Wrench, title: f.prepareTitle, desc: f.prepareDesc, done: recipeSteps > 0 || auditClean },
    { page: "visualize", icon: BarChart3, title: f.visualizeTitle, desc: f.visualizeDesc, done: (status?.charts_count ?? 0) > 0 },
    { page: "dashboard", icon: Layers, title: f.dashboardTitle, desc: f.dashboardDesc, done: (status?.kpis_count ?? 0) > 0 },
    { page: "insights", icon: Sparkles, title: f.insightsTitle, desc: f.insightsDesc, done: false, optional: true },
    { page: "ml", icon: BrainCircuit, title: f.mlTitle, desc: f.mlDesc, done: !!status?.ml_trained },
  ];
  const nextStep = hasData ? steps.find((s) => !s.done && !s.optional) : undefined;

  const promises = [
    { icon: ScanSearch, title: h.promiseAuditTitle, desc: h.promiseAuditDesc },
    { icon: TrendingUp, title: h.promiseOutlierTitle, desc: h.promiseOutlierDesc },
    { icon: Scale, title: h.promiseVerdictTitle, desc: h.promiseVerdictDesc },
  ];

  const nf = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "fr-FR");

  // --- Reusable pieces ------------------------------------------------------
  const uploadInput = (
    <input
      type="file"
      className="hidden"
      accept={FILE_TYPES}
      onChange={(e) => {
        if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
        e.target.value = "";
      }}
    />
  );

  const sampleButtonIcon = (id: string, isLoaded: boolean) =>
    loadingSample === id ? (
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
    ) : isLoaded ? (
      <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--status-ok)" }} />
    ) : (
      <ArrowRight className="h-3.5 w-3.5" />
    );

  return (
    <div className="space-y-6 pb-8">
      {/* ---------------------------------------------------------------- Hero */}
      <section
        className="relative overflow-hidden rounded-2xl border p-6 sm:p-8"
        style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-line)" }}
      >
        {/* Faint brand mark, purely decorative */}
        <LogoMark
          size={260}
          className="pointer-events-none absolute -right-10 -top-6 hidden opacity-[0.06] lg:block"
        />
        <div className="relative max-w-3xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ backgroundColor: "var(--brand-accent-soft)", color: "var(--brand-accent)" }}
            >
              <CheckCircle2 className="h-3 w-3" />
              {h.eyebrow}
            </span>
            <span className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
              {h.stats}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[32px] sm:leading-tight" style={{ color: "var(--text-main)" }}>
            {h.title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
            {h.subtitle}
          </p>

          {hasData && (
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button
                onClick={() => onNavigate(nextStep?.page ?? "dashboard")}
                className="gap-2"
                style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
              >
                {nextStep ? `${h.continueTo}: ${nextStep.title}` : h.allDone}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" onClick={() => onNavigate("data")} className="gap-2">
                <Database className="h-4 w-4" />
                {t.nav.data}
              </Button>
            </div>
          )}
        </div>

        {/* The three things PyBI promises to be honest about */}
        <div className="relative mt-6 grid grid-cols-1 gap-3 border-t pt-5 md:grid-cols-3" style={{ borderColor: "var(--surface-line)" }}>
          {promises.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.title} className="flex gap-3">
                <div
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "var(--brand-accent-soft)", color: "var(--brand-accent)" }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold">{p.title}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                    {p.desc}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {hasData && status ? (
        <>
          {/* ------------------------------------------------ Dataset briefing */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <TrustCard status={status} quality={quality} lang={lang} nf={nf} />

            <Card className="lg:col-span-7">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{h.issuesTitle}</CardTitle>
                <CardDescription>{h.issuesSubtitle}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {!quality ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--brand-accent)" }} />
                  </div>
                ) : issues.length === 0 ? (
                  <div
                    className="flex items-center gap-2 rounded-lg border p-3 text-xs"
                    style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card-2)" }}
                  >
                    <CheckCircle2 className="h-4 w-4" style={{ color: "var(--status-ok)" }} />
                    {h.issuesNone}
                  </div>
                ) : (
                  issues.slice(0, 3).map((s) => {
                    const text = suggestionText(s, lang);
                    const dot =
                      s.severity === "high" ? "var(--status-stop)" : s.severity === "medium" ? "var(--status-warn)" : "var(--text-muted)";
                    return (
                      <div
                        key={s.id}
                        className="flex gap-3 rounded-lg border p-3"
                        style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card-2)" }}
                      >
                        <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full" style={{ backgroundColor: dot }} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">{text.title}</div>
                          <div className="mt-0.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                            {text.message}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {issues.length > 3 && `+${issues.length - 3} ${lang === "en" ? "more" : "autres"}`}
                  </span>
                  <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => onNavigate("quality")}>
                    {h.issuesReview}
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* --------------------------------------------------- Analysis path */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{h.pathTitle}</CardTitle>
              <CardDescription>{h.pathSubtitle}</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
                {steps.map((s, i) => {
                  const Icon = s.icon;
                  const isNext = s === nextStep;
                  return (
                    <li key={s.page}>
                      <button
                        type="button"
                        onClick={() => onNavigate(s.page)}
                        className="flex h-full w-full flex-col rounded-xl border p-3 text-left transition-all hover:shadow-sm"
                        style={{
                          backgroundColor: isNext ? "var(--brand-accent-soft)" : "var(--surface-card-2)",
                          borderColor: isNext ? "var(--brand-accent)" : "var(--surface-line)",
                        }}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="font-mono text-[10px] font-bold" style={{ color: "var(--brand-accent)" }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          {s.done ? (
                            <CheckCircle2 className="h-4 w-4" style={{ color: "var(--status-ok)" }} />
                          ) : (
                            <Icon className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                          )}
                        </div>
                        <div className="mt-2 text-xs font-semibold leading-tight">{s.title}</div>
                        <div className="mt-auto pt-2 text-[10px] font-medium" style={{ color: isNext ? "var(--brand-accent)" : "var(--text-muted)" }}>
                          {isNext ? `${h.next} →` : s.done ? h.done : s.optional ? h.optional : ""}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {/* ------------------------------------------------- Switch dataset */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="text-sm font-semibold">{h.switchTitle}</div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {h.switchSubtitle}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {samples.map((s) => {
                  const isLoaded = !!status.dataset_name?.startsWith(s.id);
                  return (
                    <Button
                      key={s.id}
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs"
                      disabled={loadingSample !== null || isLoaded}
                      onClick={() => handleLoadSample(s.id)}
                    >
                      {sampleButtonIcon(s.id, isLoaded)}
                      {s.title}
                    </Button>
                  );
                })}
                <label
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium"
                  style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                >
                  {uploadInput}
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5" />}
                  {h.uploadTitle}
                </label>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <>
          {/* ------------------------------------------ Get started (no data) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <UploadCloud className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
                  {h.uploadTitle}
                </CardTitle>
                <CardDescription>{h.uploadSubtitle}</CardDescription>
              </CardHeader>
              <CardContent>
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-all"
                  style={{
                    borderColor: dragActive ? "var(--brand-accent)" : "var(--surface-line)",
                    backgroundColor: dragActive ? "var(--brand-accent-soft)" : "var(--surface-card-2)",
                  }}
                >
                  {uploadInput}
                  {uploading ? (
                    <Loader2 className="h-8 w-8 animate-spin" style={{ color: "var(--brand-accent)" }} />
                  ) : (
                    <UploadCloud className="h-8 w-8" style={{ color: "var(--brand-accent)" }} />
                  )}
                  <div className="mt-3 text-sm font-semibold">{uploading ? t.common.loading : t.data.dropzoneTitle}</div>
                  <div className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                    {t.data.dropzoneSubtitle}
                  </div>
                </label>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{h.samplesTitle}</CardTitle>
                <CardDescription>{h.samplesSubtitle}</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {samples.map((s) => {
                  const Icon = s.icon;
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between rounded-xl border p-4"
                      style={{ backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <div
                            className="flex h-9 w-9 items-center justify-center rounded-lg border"
                            style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)", color: s.color }}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {nf(s.rows)} {h.rows}
                          </Badge>
                        </div>
                        <h3 className="mt-3 text-xs font-semibold">{s.title}</h3>
                        <div className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                          {s.domain}
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                          {s.desc}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        className="mt-4 w-full gap-1.5 text-xs"
                        disabled={loadingSample !== null}
                        onClick={() => handleLoadSample(s.id)}
                      >
                        {sampleButtonIcon(s.id, false)}
                        {h.loadSample}
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* ------------------------------------------------- How it works */}
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">{h.howTitle}</h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {h.howSubtitle}
              </p>
            </div>
            <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => {
                const Icon = s.icon;
                return (
                  <li
                    key={s.page}
                    className="rounded-xl border p-4"
                    style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-line)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-[11px] font-bold" style={{ color: "var(--brand-accent)" }}>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <Icon className="h-4 w-4" style={{ color: "var(--text-muted)" }} />
                      <span className="text-xs font-semibold">{s.title}</span>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                      {s.desc}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

/**
 * "Can you trust this data?" — the health score as a ring coloured by band
 * (same 85 / 65 thresholds as the Data Quality page), a plain-language verdict,
 * and the four sub-scores it is built from.
 */
function TrustCard({
  status,
  quality,
  lang,
  nf,
}: {
  status: SystemStatus;
  quality: QualityReport | null;
  lang: Language;
  nf: (n: number) => string;
}) {
  const h = translations[lang].home;
  const score = quality ? Math.round(quality.health_score) : null;
  const level = score === null ? null : healthLevel(score);
  const color = level ? HEALTH_COLOR[level] : "var(--text-muted)";
  const verdict = level === "good" ? h.levelGood : level === "fair" ? h.levelFair : h.levelPoor;
  const verdictDesc = level === "good" ? h.levelGoodDesc : level === "fair" ? h.levelFairDesc : h.levelPoorDesc;

  const r = 34;
  const circ = 2 * Math.PI * r;
  const subScores = quality
    ? [
        { label: h.completeness, value: quality.completeness_score },
        { label: h.uniqueness, value: quality.uniqueness_score },
        { label: h.validity, value: quality.validity_score },
        { label: h.consistency, value: quality.consistency_score },
      ]
    : [];

  return (
    <Card className="lg:col-span-5">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{h.trustTitle}</CardTitle>
        <CardDescription className="font-mono text-[11px]">
          {status.dataset_name} · {nf(status.rows)} {h.rows} × {status.cols} {h.columns}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <svg width="84" height="84" viewBox="0 0 84 84" className="flex-shrink-0" role="img" aria-label={`${score ?? "—"} / 100`}>
            <circle cx="42" cy="42" r={r} fill="none" stroke="var(--surface-line)" strokeWidth="7" />
            <circle
              cx="42"
              cy="42"
              r={r}
              fill="none"
              stroke={color}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ - ((score ?? 0) / 100) * circ}
              transform="rotate(-90 42 42)"
            />
            <text x="42" y="47" textAnchor="middle" className="font-mono" fontSize="18" fontWeight="700" fill="var(--text-main)">
              {score ?? "—"}
            </text>
          </svg>
          <div className="min-w-0">
            {level && (
              <div className="text-sm font-semibold" style={{ color }}>
                {verdict}
              </div>
            )}
            <p className="mt-0.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {level ? verdictDesc : translations[lang].common.loading}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          {subScores.map((s) => (
            <div key={s.label}>
              <div className="flex justify-between text-[11px]">
                <span style={{ color: "var(--text-muted)" }}>{s.label}</span>
                <span className="font-mono font-semibold">{Math.round(s.value)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full" style={{ backgroundColor: "var(--surface-line)" }}>
                <div
                  className="h-1.5 rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, s.value))}%`, backgroundColor: HEALTH_COLOR[healthLevel(s.value)] }}
                />
              </div>
            </div>
          ))}
        </div>

        {quality && (
          <div className="flex flex-wrap gap-1.5 border-t pt-3 text-[11px]" style={{ borderColor: "var(--surface-line)" }}>
            <Badge variant="outline" className="font-mono text-[10px]">
              {nf(quality.total_missing)} {h.missingCells}
            </Badge>
            <Badge variant="outline" className="font-mono text-[10px]">
              {nf(quality.duplicate_rows)} {h.duplicateRows}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {status.use_cleaned ? h.viewCleaned : h.viewOriginal}
            </Badge>
            <Badge variant="outline" className="font-mono text-[10px]">
              {status.recipe_steps} {status.recipe_steps === 1 ? h.recipeStep : h.recipeSteps}
            </Badge>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
