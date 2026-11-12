import React from "react";
import {
  LayoutDashboard,
  Database,
  ShieldCheck,
  SlidersHorizontal,
  BarChart3,
  PieChart,
  Sparkles,
  BrainCircuit,
  Layers,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/Badge";
import type { SystemStatus } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";

export type PageId =
  | "home"
  | "data"
  | "quality"
  | "prepare"
  | "visualize"
  | "dashboard"
  | "insights"
  | "ml";

interface SidebarProps {
  currentPage: PageId;
  onSelectPage: (page: PageId) => void;
  status: SystemStatus | null;
  lang: Language;
}

export function Sidebar({ currentPage, onSelectPage, status, lang }: SidebarProps) {
  const t = translations[lang];

  const navItems: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "home", label: t.nav.home, icon: LayoutDashboard },
    { id: "data", label: t.nav.data, icon: Database },
    { id: "quality", label: t.nav.quality, icon: ShieldCheck },
    { id: "prepare", label: t.nav.prepare, icon: SlidersHorizontal },
    { id: "visualize", label: t.nav.visualize, icon: BarChart3 },
    { id: "dashboard", label: t.nav.dashboard, icon: PieChart },
    { id: "insights", label: t.nav.insights, icon: Sparkles },
    { id: "ml", label: t.nav.ml, icon: BrainCircuit },
  ];

  return (
    <aside className="fixed left-0 top-0 bottom-0 z-40 flex w-64 flex-col border-r border-zinc-200 bg-zinc-900 text-zinc-100 select-none">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-zinc-800 px-5">
        <div className="flex items-center space-x-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <span className="font-semibold tracking-tight text-sm text-zinc-100">PyBI Studio</span>
            <span className="block text-[10px] text-zinc-400">v2.0 Web</span>
          </div>
        </div>
        <Badge variant="outline" className="border-zinc-700 bg-zinc-800/80 text-[10px] text-zinc-300">
          PRO
        </Badge>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <div className="px-3 pb-2 text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
          Workflow
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectPage(item.id)}
              className={cn(
                "group flex w-full items-center rounded-md px-3 py-2 text-xs font-medium transition-colors",
                isActive
                  ? "bg-zinc-800 text-zinc-50 font-semibold shadow-sm"
                  : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200"
              )}
            >
              <Icon
                className={cn(
                  "mr-3 h-4 w-4 flex-shrink-0 transition-colors",
                  isActive ? "text-zinc-50" : "text-zinc-400 group-hover:text-zinc-200"
                )}
              />
              <span className="truncate">{item.label}</span>
              {item.id === "prepare" && status?.recipe_steps ? (
                <span className="ml-auto rounded-full bg-zinc-700 px-1.5 py-0.2 text-[10px] text-zinc-300">
                  {status.recipe_steps}
                </span>
              ) : null}
              {item.id === "dashboard" && status?.charts_count ? (
                <span className="ml-auto rounded-full bg-zinc-700 px-1.5 py-0.2 text-[10px] text-zinc-300">
                  {status.charts_count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Dataset Status Footer */}
      <div className="border-t border-zinc-800 p-4">
        {status?.has_data ? (
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 flex-shrink-0" />
              <span className="truncate font-medium text-zinc-200">
                {status.dataset_name}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
              <span>{status.rows.toLocaleString()} {t.common.rows}</span>
              <span>{status.cols} {t.common.cols}</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center space-x-2 rounded-lg border border-dashed border-zinc-800 p-3 text-xs text-zinc-400">
            <AlertCircle className="h-3.5 w-3.5 text-amber-400 flex-shrink-0" />
            <span className="truncate">{t.common.noData}</span>
          </div>
        )}
      </div>
    </aside>
  );
}
