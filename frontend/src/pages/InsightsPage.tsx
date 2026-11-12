import React, { useEffect, useState } from "react";
import {
  Sparkles,
  Pin,
  CheckCircle,
  TrendingUp,
  GitBranch,
  BarChart2,
  AlertOctagon,
  ArrowRight,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { PlotlyChart } from "@/components/PlotlyChart";
import { api, InsightItem } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";
import type { PageId } from "@/components/Sidebar";

interface InsightsPageProps {
  lang: Language;
  onNavigate: (page: PageId) => void;
  onChartPinned: () => void;
}

export function InsightsPage({ lang, onNavigate, onChartPinned }: InsightsPageProps) {
  const t = translations[lang];

  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [pinnedId, setPinnedId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    api.getInsights()
      .then((data) => setInsights(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handlePin = async (spec: Record<string, any>, idx: number) => {
    try {
      await api.pinChart(spec);
      onChartPinned();
      setPinnedId(idx);
      setTimeout(() => setPinnedId(null), 2500);
    } catch (err: any) {
      alert(`Failed to pin insight: ${err.message}`);
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category.toLowerCase()) {
      case "correlation":
        return <GitBranch className="h-3.5 w-3.5 text-blue-500" />;
      case "trend":
        return <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />;
      case "anomaly":
        return <AlertOctagon className="h-3.5 w-3.5 text-rose-500" />;
      default:
        return <BarChart2 className="h-3.5 w-3.5 text-purple-500" />;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {t.insights.title}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {t.insights.subtitle}
        </p>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-zinc-400">
          {t.common.loading}
        </div>
      ) : insights.length > 0 ? (
        <div className="space-y-6">
          {insights.map((ins, idx) => {
            const isPinned = pinnedId === idx;
            return (
              <Card key={idx} className="overflow-hidden">
                <CardHeader className="p-5 pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-100 dark:bg-zinc-800">
                        {getCategoryIcon(ins.category)}
                      </div>
                      <Badge variant="outline" className="text-[10px] uppercase font-mono">
                        {ins.category}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        Relevance: {Math.round(ins.importance * 100)}%
                      </Badge>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      disabled={isPinned}
                      onClick={() => handlePin(ins.spec, idx)}
                    >
                      {isPinned ? (
                        <>
                          <CheckCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                          {t.common.pinned}
                        </>
                      ) : (
                        <>
                          <Pin className="mr-1.5 h-3.5 w-3.5" />
                          {t.insights.pinInsight}
                        </>
                      )}
                    </Button>
                  </div>

                  <CardTitle className="text-base mt-3">{ins.title}</CardTitle>
                  <CardDescription className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed mt-1">
                    {ins.description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-5 pt-0">
                  <div className="rounded-lg border border-zinc-100 bg-zinc-50/50 p-2 dark:border-zinc-900 dark:bg-zinc-900/50">
                    <PlotlyChart plotlyJson={ins.plotly_json} height={340} />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 p-12 text-center text-xs text-zinc-400 dark:border-zinc-800">
          <Sparkles className="mb-2 h-8 w-8 text-zinc-300 dark:text-zinc-700" />
          <p>{t.insights.noInsights}</p>
        </div>
      )}
    </div>
  );
}
