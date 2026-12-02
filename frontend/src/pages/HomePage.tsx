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
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import type { PageId, QualityReport, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface HomePageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function HomePage({ status, lang, onRefreshStatus, onNavigate }: HomePageProps) {
  const t = translations[lang];
  const { notify } = useTheme();
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [quality, setQuality] = useState<QualityReport | null>(null);

  useEffect(() => {
    let active = true;
    if (status?.has_data) {
      api
        .getQuality()
        .then((q) => {
          if (active) setQuality(q);
        })
        .catch(() => {});
    } else {
      setQuality(null);
    }
    return () => {
      active = false;
    };
  }, [status?.has_data, status?.dataset_name, status?.rows, status?.recipe_steps, status?.use_cleaned]);

  const handleLoadSample = async (sampleId: string) => {
    setLoadingSample(sampleId);
    try {
      await api.loadSample(sampleId);
      await onRefreshStatus();
      notify(lang === "en" ? `Loaded ${sampleId} dataset.` : `Jeu de données ${sampleId} chargé.`, "success");
      onNavigate("data");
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
      onNavigate("data");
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
          ? "E-commerce orders with dates, regions, categories, discounts, returns, and revenue."
          : "Commandes e-commerce avec dates, régions, catégories, remises et chiffre d'affaires.",
      rows: lang === "en" ? "2,015 rows" : "2 015 lignes",
      domain: lang === "en" ? "Business / BI" : "Commerce / BI",
      icon: ShoppingBag,
      color: "text-teal-700 dark:text-teal-300",
      bg: "bg-teal-600/10",
    },
    {
      id: "sensors",
      title: lang === "en" ? "IoT Telemetry & Failures" : "Télémétrie IoT & Pannes",
      desc:
        lang === "en"
          ? "Industrial timestamps with temperature, vibration, power draw, and failure labels."
          : "Relevés industriels avec température, vibration, consommation et indicateur de panne.",
      rows: lang === "en" ? "5,760 rows" : "5 760 lignes",
      domain: lang === "en" ? "Engineering / IoT" : "Ingénierie / IoT",
      icon: Cpu,
      color: "text-blue-700 dark:text-blue-300",
      bg: "bg-blue-600/10",
    },
    {
      id: "students",
      title: lang === "en" ? "Student Performance" : "Performance Étudiants",
      desc:
        lang === "en"
          ? "Academic records covering study hours, attendance, midterm scores, and pass outcomes."
          : "Données scolaires avec heures d'étude, présence, notes et réussite finale.",
      rows: lang === "en" ? "1,000 rows" : "1 000 lignes",
      domain: lang === "en" ? "Education / ML" : "Éducation / ML",
      icon: GraduationCap,
      color: "text-amber-700 dark:text-amber-300",
      bg: "bg-amber-600/10",
    },
  ];

  const capabilities = [
    { icon: Database, title: t.home.features.ingestTitle, desc: t.home.features.ingestDesc, page: "data" as PageId },
    { icon: ShieldCheck, title: t.home.features.qualityTitle, desc: t.home.features.qualityDesc, page: "quality" as PageId },
    { icon: Wrench, title: t.home.features.prepareTitle, desc: t.home.features.prepareDesc, page: "prepare" as PageId },
    { icon: BarChart3, title: t.home.features.visualizeTitle, desc: t.home.features.visualizeDesc, page: "visualize" as PageId },
    { icon: Layers, title: t.home.features.dashboardTitle, desc: t.home.features.dashboardDesc, page: "dashboard" as PageId },
    { icon: BrainCircuit, title: t.home.features.mlTitle, desc: t.home.features.mlDesc, page: "ml" as PageId },
  ];

  const workflowSteps: Array<{ step: string; title: string; page: PageId; icon: any }> = [
    { step: "01", title: t.nav.data, page: "data", icon: Database },
    { step: "02", title: t.nav.quality, page: "quality", icon: ShieldCheck },
    { step: "03", title: t.nav.prepare, page: "prepare", icon: Wrench },
    { step: "04", title: t.nav.visualize, page: "visualize", icon: BarChart3 },
    { step: "05", title: t.nav.dashboard, page: "dashboard", icon: Layers },
    { step: "06", title: t.nav.insights, page: "insights", icon: Sparkles },
    { step: "07", title: t.nav.ml, page: "ml", icon: BrainCircuit },
    { step: "08", title: t.nav.settings, page: "settings", icon: SlidersHorizontal },
  ];

  return (
    <div className="space-y-7 pb-8">
      {/* Hero Banner */}
      <div
        className="relative overflow-hidden rounded-2xl border p-6 sm:p-8"
        style={{
          backgroundColor: "var(--surface-card)",
          borderColor: "var(--surface-line)",
        }}
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-15 blur-3xl"
          style={{ backgroundColor: "var(--brand-accent)" }}
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="font-mono text-[11px]"
                style={{ borderColor: "var(--brand-accent)", color: "var(--brand-accent)" }}
              >
                PyBI Studio v3.0
              </Badge>
              <Badge variant="secondary" className="text-[11px]">
                {lang === "en"
                  ? "34 Charts · 13 Transforms · 12 ML Models · SQLite"
                  : "34 graphiques · 13 transformations · 12 modèles ML · SQLite"}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: "var(--text-main)" }}>
              {t.home.title}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {t.home.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              onClick={() => onNavigate("data")}
              className="gap-2"
              style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
            >
              <Database className="h-4 w-4" />
              {status?.has_data
                ? lang === "en"
                  ? "Open Data Explorer"
                  : "Ouvrir l'Explorateur"
                : lang === "en"
                ? "Upload Dataset"
                : "Importer un Fichier"}
            </Button>
            {status?.has_data && (
              <Button variant="outline" onClick={() => onNavigate("dashboard")} className="gap-2">
                <Layers className="h-4 w-4" />
                {t.nav.dashboard}
              </Button>
            )}
          </div>
        </div>

        {/* Active Dataset Quick KPIs */}
        {status?.has_data && (
          <div className="mt-6 grid grid-cols-2 gap-3 border-t pt-5 sm:grid-cols-4" style={{ borderColor: "var(--surface-line)" }}>
            <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }}>
              <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                {lang === "en" ? "Active Records" : "Lignes Actives"}
              </div>
              <div className="mt-1 font-mono text-xl font-bold">{status.rows.toLocaleString()}</div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }}>
              <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                {lang === "en" ? "Columns" : "Colonnes"}
              </div>
              <div className="mt-1 font-mono text-xl font-bold">{status.cols}</div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }}>
              <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                {lang === "en" ? "Health Score" : "Score Santé"}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-500">
                {quality ? `${Math.round(quality.health_score)} / 100` : "—"}
              </div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }}>
              <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                {lang === "en" ? "Missing / Dupes" : "Manquants / Doublons"}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold">
                {quality ? `${quality.total_missing} NA · ${quality.duplicate_rows} ${lang === "en" ? "dup" : "doublons"}` : "—"}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Upload + Sample Datasets */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <UploadCloud className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
              {t.home.uploadTitle}
            </CardTitle>
            <CardDescription>{t.home.uploadSubtitle}</CardDescription>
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
                if (e.dataTransfer.files?.[0]) {
                  handleFileUpload(e.dataTransfer.files[0]);
                }
              }}
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition-all"
              style={{
                borderColor: dragActive ? "var(--brand-accent)" : "var(--surface-line)",
                backgroundColor: dragActive ? "var(--brand-accent-soft)" : "var(--surface-card-2)",
              }}
            >
              <input
                type="file"
                className="hidden"
                accept=".csv,.tsv,.txt,.xlsx,.xls,.json,.parquet,.db,.sqlite,.sqlite3"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                }}
              />
              {uploading ? (
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: "var(--brand-accent)" }} />
              ) : (
                <UploadCloud className="h-8 w-8" style={{ color: "var(--brand-accent)" }} />
              )}
              <div className="mt-3 text-sm font-semibold">
                {uploading ? t.common.loading : t.data.dropzoneTitle}
              </div>
              <div className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                {t.data.dropzoneSubtitle}
              </div>
            </label>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{t.home.samplesTitle}</CardTitle>
            <CardDescription>{t.home.samplesSubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {samples.map((s) => {
              const Icon = s.icon;
              const isLoaded = status?.dataset_name?.startsWith(s.id);
              return (
                <div
                  key={s.id}
                  className="flex flex-col justify-between rounded-xl border p-4 transition-all hover:shadow-sm"
                  style={{
                    backgroundColor: "var(--surface-card-2)",
                    borderColor: isLoaded ? "var(--brand-accent)" : "var(--surface-line)",
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${s.bg}`}>
                        <Icon className={`h-4 w-4 ${s.color}`} />
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {s.rows}
                      </Badge>
                    </div>
                    <h3 className="mt-3 text-xs font-semibold">{s.title}</h3>
                    <div className="text-[10px] font-medium" style={{ color: "var(--brand-accent)" }}>
                      {s.domain}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                      {s.desc}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant={isLoaded ? "secondary" : "default"}
                    className="mt-4 w-full gap-1.5 text-xs"
                    disabled={loadingSample !== null}
                    onClick={() => handleLoadSample(s.id)}
                  >
                    {loadingSample === s.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isLoaded ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" />
                    )}
                    {isLoaded ? (lang === "en" ? "Loaded" : "Chargé") : t.home.loadSample}
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Interactive Workflow Pipeline Strip */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t.home.workflowTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
            {workflowSteps.map((w) => {
              const Icon = w.icon;
              const disabled = w.page !== "data" && w.page !== "settings" && !status?.has_data;
              return (
                <button
                  key={w.step}
                  type="button"
                  disabled={disabled}
                  onClick={() => onNavigate(w.page)}
                  className="flex flex-col items-start rounded-xl border p-3 text-left transition-all hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-45"
                  style={{
                    backgroundColor: "var(--surface-card-2)",
                    borderColor: "var(--surface-line)",
                  }}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-mono text-[10px] font-bold" style={{ color: "var(--brand-accent)" }}>
                      {w.step}
                    </span>
                    <Icon className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                  </div>
                  <div className="mt-2 text-xs font-semibold leading-tight">{w.title}</div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Capabilities Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {capabilities.map((cap) => {
          const Icon = cap.icon;
          const disabled = cap.page !== "data" && !status?.has_data;
          return (
            <Card key={cap.title} className="transition-all hover:shadow-md">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ backgroundColor: "var(--brand-accent-soft)", color: "var(--brand-accent)" }}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={disabled}
                    onClick={() => onNavigate(cap.page)}
                    className="h-7 gap-1 px-2 text-xs"
                  >
                    {lang === "en" ? "Open" : "Ouvrir"}
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
                <CardTitle className="pt-2 text-sm">{cap.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                  {cap.desc}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
