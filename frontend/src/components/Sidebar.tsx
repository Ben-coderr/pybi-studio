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
  PanelLeftClose,
  PanelLeftOpen,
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
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  currentPage,
  onSelectPage,
  status,
  lang,
  isCollapsed,
  onToggleCollapse,
}: SidebarProps) {
  const t = translations[lang];

  const navItems: Array<{
    id: PageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: "home", label: t.nav.home, icon: LayoutDashboard },
    { id: "data", label: t.nav.data, icon: Database },
    { id: "quality", label: t.nav.quality, icon: ShieldCheck },
    {
      id: "prepare",
      label: t.nav.prepare,
      icon: SlidersHorizontal,
      count: status?.recipe_steps || 0,
    },
    { id: "visualize", label: t.nav.visualize, icon: BarChart3 },
    {
      id: "dashboard",
      label: t.nav.dashboard,
      icon: PieChart,
      count: status?.charts_count || 0,
    },
    { id: "insights", label: t.nav.insights, icon: Sparkles },
    { id: "ml", label: t.nav.ml, icon: BrainCircuit },
  ];

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 bottom-0 z-40 flex flex-col border-r border-zinc-800 bg-zinc-950 text-zinc-100 select-none transition-all duration-300 ease-in-out",
        isCollapsed ? "w-16" : "w-64"
      )}
    >
      {/* Brand & Collapse Header */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-zinc-800/80 px-3 transition-all duration-300",
          isCollapsed ? "justify-center" : "justify-between px-4"
        )}
      >
        <div className="flex items-center space-x-2.5 overflow-hidden">
          <div
            onClick={onToggleCollapse}
            className="flex h-9 w-9 flex-shrink-0 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-100 ring-1 ring-zinc-700/80 hover:bg-zinc-800 hover:ring-zinc-600 transition-all shadow-sm"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <Layers className="h-4 w-4 text-zinc-200" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col overflow-hidden whitespace-nowrap">
              <span className="font-semibold tracking-tight text-sm text-zinc-100">
                PyBI Studio
              </span>
              <span className="text-[10px] text-zinc-400 font-mono">v2.0 Web</span>
            </div>
          )}
        </div>

        {!isCollapsed && (
          <button
            onClick={onToggleCollapse}
            className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-2 py-4">
        {!isCollapsed && (
          <div className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
            Workflow
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          const hasBadge = (item.count || 0) > 0;

          return (
            <button
              key={item.id}
              onClick={() => onSelectPage(item.id)}
              title={isCollapsed ? `${item.label}${hasBadge ? ` (${item.count})` : ""}` : undefined}
              className={cn(
                "group relative flex w-full items-center rounded-lg text-xs font-medium transition-all duration-200",
                isCollapsed
                  ? "h-10 justify-center px-0"
                  : "h-9 px-3 justify-start",
                isActive
                  ? "bg-zinc-800 text-zinc-50 shadow-sm font-semibold ring-1 ring-zinc-700/60"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
              )}
            >
              <Icon
                className={cn(
                  "flex-shrink-0 transition-transform duration-200 group-hover:scale-105",
                  isCollapsed ? "h-4 w-4" : "mr-3 h-4 w-4",
                  isActive ? "text-zinc-100" : "text-zinc-400 group-hover:text-zinc-200"
                )}
              />

              {!isCollapsed && (
                <>
                  <span className="truncate">{item.label}</span>
                  {hasBadge && (
                    <span className="ml-auto rounded-full bg-zinc-800 border border-zinc-700 px-1.5 py-0.2 text-[10px] font-mono text-zinc-300">
                      {item.count}
                    </span>
                  )}
                </>
              )}

              {/* Collapsed Badge Dot Indicator */}
              {isCollapsed && hasBadge && (
                <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-blue-500 ring-2 ring-zinc-950" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Dataset Status & Shrink Toggle Footer */}
      <div className="border-t border-zinc-800/80 p-2">
        {/* Dataset Status */}
        {status?.has_data ? (
          isCollapsed ? (
            <div
              className="flex h-10 w-full items-center justify-center rounded-lg bg-zinc-900/80 text-emerald-400 cursor-pointer"
              title={`${status.dataset_name} (${status.rows.toLocaleString()} rows × ${status.cols} cols)`}
              onClick={() => onSelectPage("data")}
            >
              <CheckCircle2 className="h-4 w-4" />
            </div>
          ) : (
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5 text-xs">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 flex-shrink-0" />
                <span className="truncate font-medium text-zinc-200">
                  {status.dataset_name}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
                <span>{status.rows.toLocaleString()} rows</span>
                <span>{status.cols} cols</span>
              </div>
            </div>
          )
        ) : isCollapsed ? (
          <div
            className="flex h-10 w-full items-center justify-center rounded-lg border border-dashed border-zinc-800 text-amber-400 cursor-pointer"
            title="No dataset loaded"
            onClick={() => onSelectPage("home")}
          >
            <AlertCircle className="h-4 w-4" />
          </div>
        ) : (
          <div className="flex items-center space-x-2 rounded-lg border border-dashed border-zinc-800 p-2.5 text-xs text-zinc-400">
            <AlertCircle className="h-3.5 w-3.5 text-amber-400 flex-shrink-0" />
            <span className="truncate">{t.common.noData}</span>
          </div>
        )}

        {/* Collapsed Expand Trigger at Bottom */}
        {isCollapsed && (
          <button
            onClick={onToggleCollapse}
            className="mt-2 flex h-8 w-full items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 transition-colors"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
      </div>
    </aside>
  );
}
