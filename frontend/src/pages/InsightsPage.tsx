import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles, RefreshCw, Pin, Loader2 } from "lucide-react";
import type { InsightItem, PageId, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface InsightsPageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function InsightsPage({ status, lang, onRefreshStatus, onNavigate }: InsightsPageProps) {
  const t = translations[lang];
  const { notify } = useTheme();
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [catFilter, setCatFilter] = useState("all");

  const scanInsights = useCallback(async () => {
    if (!status?.has_data) return;
    setLoading(true);
    try {
      const list = await api.getInsights();
      setInsights(list);
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to generate insights" : "Impossible de générer les insights"), "error");
    } finally {
      setLoading(false);
    }
  }, [status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, notify]);

  useEffect(() => {
    scanInsights();
  }, [scanInsights]);

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(insights.map((i) => i.category)));
    return ["all", ...uniq];
  }, [insights]);

  const visibleInsights = useMemo(() => {
    if (catFilter === "all") return insights;
    return insights.filter((i) => i.category === catFilter);
  }, [insights, catFilter]);

  if (!status?.has_data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Sparkles className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.insights.title}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t.insights.subtitle}
          </p>
        </div>

        <Button size="sm" variant="outline" onClick={scanInsights} disabled={loading} className="gap-1.5">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {lang === "en" ? "Rescan Dataset" : "Réanalyser"}
        </Button>
      </div>

      {/* Category Filter Pills */}
      {insights.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className="rounded-lg border px-3 py-1 text-xs font-medium capitalize transition-all"
              style={
                catFilter === cat
                  ? { backgroundColor: "var(--brand-accent)", borderColor: "var(--brand-accent)", color: "#ffffff" }
                  : { backgroundColor: "var(--surface-card)", borderColor: "var(--surface-line)", color: "var(--text-muted)" }
              }
            >
              {t.insights.categories[cat] ?? cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin" style={{ color: "var(--brand-accent)" }} />
        </div>
      ) : visibleInsights.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            {t.insights.noInsights}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {visibleInsights.map((ins) => (
            <Card key={ins.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {t.insights.categories[ins.category] ?? ins.category}
                      </Badge>
                      <Badge variant="success" className="font-mono text-[10px]">
                        {Math.round(ins.importance)}/100
                      </Badge>
                    </div>
                    <CardTitle className="text-sm">{ins.title}</CardTitle>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.pinChart(ins.spec);
                      await onRefreshStatus();
                      notify(t.common.pinned, "success");
                    }}
                    className="gap-1 flex-shrink-0"
                  >
                    <Pin className="h-3.5 w-3.5" />
                    {t.insights.pinInsight}
                  </Button>
                </div>
                <CardDescription className="leading-relaxed">{ins.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <PlotlyChart figure={ins.plotly_json} height={290} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
