import React, { useState } from "react";
import {
  Database,
  ShieldCheck,
  SlidersHorizontal,
  BarChart3,
  PieChart,
  BrainCircuit,
  ArrowRight,
  TrendingUp,
  GraduationCap,
  Activity,
  CheckCircle2,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";
import type { PageId } from "@/components/Sidebar";

interface HomePageProps {
  lang: Language;
  onNavigate: (page: PageId) => void;
  onDatasetLoaded: () => void;
}

export function HomePage({ lang, onNavigate, onDatasetLoaded }: HomePageProps) {
  const t = translations[lang];
  const [loadingSample, setLoadingSample] = useState<string | null>(null);

  const samples = [
    {
      id: "sales",
      name: "Superstore Retail Sales",
      filename: "sales.csv",
      icon: TrendingUp,
      rows: "2,000",
      cols: "12",
      badge: "Commerce",
      description:
        "Global store sales transactions with revenue, discounts, profit, customer regions, and categories.",
    },
    {
      id: "students",
      name: "Student Academic Performance",
      filename: "students.csv",
      icon: GraduationCap,
      rows: "1,000",
      cols: "8",
      badge: "Education",
      description:
        "Exam scores, demographics, study hours, and parental education with missing values and outliers.",
    },
    {
      id: "sensors",
      name: "IoT Industrial Sensors",
      filename: "sensors.csv",
      icon: Activity,
      rows: "5,000",
      cols: "7",
      badge: "Time-Series",
      description:
        "High-frequency sensor telemetry measuring temperature, pressure, vibration, and machinery anomalies.",
    },
  ];

  const handleLoadSample = async (sampleName: string) => {
    try {
      setLoadingSample(sampleName);
      await api.loadSample(sampleName);
      onDatasetLoaded();
      onNavigate("data");
    } catch (err: any) {
      alert(`Failed to load sample: ${err.message}`);
    } finally {
      setLoadingSample(null);
    }
  };

  const featureCards = [
    {
      icon: Database,
      title: t.home.features.ingestTitle,
      desc: t.home.features.ingestDesc,
      target: "data" as PageId,
    },
    {
      icon: ShieldCheck,
      title: t.home.features.qualityTitle,
      desc: t.home.features.qualityDesc,
      target: "quality" as PageId,
    },
    {
      icon: SlidersHorizontal,
      title: t.home.features.prepareTitle,
      desc: t.home.features.prepareDesc,
      target: "prepare" as PageId,
    },
    {
      icon: BarChart3,
      title: t.home.features.visualizeTitle,
      desc: t.home.features.visualizeDesc,
      target: "visualize" as PageId,
    },
    {
      icon: PieChart,
      title: t.home.features.dashboardTitle,
      desc: t.home.features.dashboardDesc,
      target: "dashboard" as PageId,
    },
    {
      icon: BrainCircuit,
      title: t.home.features.mlTitle,
      desc: t.home.features.mlDesc,
      target: "ml" as PageId,
    },
  ];

  return (
    <div className="space-y-10 pb-12">
      {/* Hero Section */}
      <div className="rounded-xl border border-zinc-200 bg-gradient-to-b from-zinc-50 to-white p-8 dark:border-zinc-800 dark:from-zinc-900 dark:to-zinc-950">
        <div className="max-w-2xl space-y-4">
          <Badge variant="outline" className="border-zinc-300 dark:border-zinc-700 text-xs">
            Architecture 2.0 Web Stack
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {t.home.title}
          </h1>
          <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {t.home.subtitle}
          </p>
          <div className="pt-2 flex items-center space-x-3">
            <Button onClick={() => onNavigate("data")} className="space-x-2 text-xs">
              <span>{t.data.dropzoneTitle}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Quick Start Samples */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {t.home.samplesTitle}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t.home.samplesSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {samples.map((s) => {
            const Icon = s.icon;
            const isLoading = loadingSample === s.id;
            return (
              <Card key={s.id} className="flex flex-col justify-between hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors">
                <CardHeader className="space-y-3 pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100">
                      <Icon className="h-4 w-4" />
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      {s.badge}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-sm">{s.name}</CardTitle>
                    <CardDescription className="mt-1 line-clamp-2">
                      {s.description}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="mb-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800">
                    <span>{s.rows} rows</span>
                    <span>{s.cols} columns</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs"
                    disabled={isLoading}
                    onClick={() => handleLoadSample(s.id)}
                  >
                    {isLoading ? t.common.loading : t.home.loadSample}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Workflow Features Grid */}
      <div className="space-y-4">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Core BI Capabilities
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featureCards.map((f, i) => {
            const Icon = f.icon;
            return (
              <Card
                key={i}
                className="cursor-pointer transition-all hover:border-zinc-400 hover:shadow-sm dark:hover:border-zinc-600"
                onClick={() => onNavigate(f.target)}
              >
                <CardHeader className="p-5">
                  <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-xs font-semibold">{f.title}</CardTitle>
                  <CardDescription className="text-[11px] leading-relaxed">
                    {f.desc}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
