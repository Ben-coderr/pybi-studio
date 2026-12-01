import React from "react";
import {
  LayoutDashboard,
  Database,
  ShieldCheck,
  Wrench,
  BarChart3,
  Layers,
  Sparkles,
  BrainCircuit,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Hexagon,
} from "lucide-react";
import type { PageId, SystemStatus } from "@/types/api";
import { useTheme } from "@/lib/theme";
import { translations, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface SidebarProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  status: SystemStatus | null;
  lang: Language;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  currentPage,
  onNavigate,
  status,
  lang,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const { settings } = useTheme();
  const t = translations[lang].nav;

  const groups: Array<{
    title: string;
    items: Array<{
      id: PageId;
      label: string;
      icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
      badge?: string | number | null;
      requiresData?: boolean;
    }>;
  }> = [
    {
      title: lang === "en" ? "Workspace" : "Espace",
      items: [
        { id: "home", label: t.home, icon: LayoutDashboard },
        { id: "data", label: t.data, icon: Database },
      ],
    },
    {
      title: lang === "en" ? "Audit & Prepare" : "Audit & Préparation",
      items: [
        { id: "quality", label: t.quality, icon: ShieldCheck, requiresData: true },
        {
          id: "prepare",
          label: t.prepare,
          icon: Wrench,
          badge: status?.recipe_steps ? status.recipe_steps : null,
          requiresData: true,
        },
      ],
    },
    {
      title: lang === "en" ? "Explore & Model" : "Analyse & Modèles",
      items: [
        { id: "visualize", label: t.visualize, icon: BarChart3, requiresData: true },
        {
          id: "dashboard",
          label: t.dashboard,
          icon: Layers,
          badge:
            status && status.kpis_count + status.charts_count > 0
              ? status.kpis_count + status.charts_count
              : null,
          requiresData: true,
        },
        { id: "insights", label: t.insights, icon: Sparkles, requiresData: true },
        {
          id: "ml",
          label: t.ml,
          icon: BrainCircuit,
          badge: status?.ml_trained ? "ML" : null,
          requiresData: true,
        },
      ],
    },
    {
      title: lang === "en" ? "Studio" : "Studio",
      items: [{ id: "settings", label: t.settings, icon: SlidersHorizontal }],
    },
  ];

  return (
    <aside
      className={cn(
        "pybi-sidebar flex h-screen flex-shrink-0 flex-col border-r transition-all duration-200 select-none",
        collapsed ? "w-[68px]" : "w-[244px]"
      )}
    >
      {/* Brand Header */}
      <div
        className="flex h-14 items-center justify-between border-b px-3.5"
        style={{ borderColor: "var(--surface-line)" }}
      >
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="flex items-center gap-2.5 overflow-hidden text-left"
        >
          <div
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg shadow-sm"
            style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
          >
            <Hexagon className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight" style={{ color: "var(--text-main)" }}>
                {settings.brandName || "PyBI Studio"}
              </div>
              <div className="truncate text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                {settings.brandTagline || "v3.0 Analytics"}
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          title={
            collapsed
              ? lang === "en" ? "Expand sidebar" : "Déplier la barre latérale"
              : lang === "en" ? "Collapse sidebar" : "Replier la barre latérale"
          }
          className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
          style={{ color: "var(--text-muted)" }}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            {!collapsed && (
              <div
                className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {group.title}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = currentPage === item.id;
              const disabled = Boolean(item.requiresData && !status?.has_data);

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onNavigate(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-all",
                    collapsed && "justify-center px-0",
                    disabled ? "cursor-not-allowed opacity-40" : "hover:bg-zinc-500/10"
                  )}
                  style={
                    isActive
                      ? {
                          backgroundColor: "var(--brand-accent-soft)",
                          color: "var(--brand-accent)",
                          fontWeight: 600,
                        }
                      : { color: "var(--text-main)" }
                  }
                >
                  <Icon
                    className="h-4 w-4 flex-shrink-0"
                    style={isActive ? { color: "var(--brand-accent)" } : { color: "var(--text-muted)" }}
                  />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate text-left">{item.label}</span>
                      {item.badge !== null && item.badge !== undefined && (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none"
                          style={{
                            backgroundColor: isActive ? "var(--brand-accent)" : "var(--surface-card-2)",
                            color: isActive ? "#ffffff" : "var(--text-muted)",
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Active Dataset Footer */}
      {!collapsed && (
        <div
          className="border-t p-3"
          style={{ borderColor: "var(--surface-line)" }}
        >
          {status?.has_data ? (
            <div
              className="rounded-lg border p-2.5 text-xs"
              style={{
                backgroundColor: "var(--surface-card-2)",
                borderColor: "var(--surface-line)",
              }}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate font-semibold" style={{ color: "var(--text-main)" }}>
                  {status.dataset_name}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                  style={{
                    backgroundColor: status.use_cleaned ? "var(--brand-accent-soft)" : "rgba(148,163,184,0.2)",
                    color: status.use_cleaned ? "var(--brand-accent)" : "var(--text-muted)",
                  }}
                >
                  {status.use_cleaned ? translations[lang].shared.clean : translations[lang].shared.raw}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                <span>{status.rows.toLocaleString()} {translations[lang].shared.rowsShort}</span>
                <span>{status.cols} {translations[lang].shared.colsShort}</span>
              </div>
            </div>
          ) : (
            <div
              className="rounded-lg border border-dashed p-2.5 text-center text-[11px]"
              style={{ borderColor: "var(--surface-line)", color: "var(--text-muted)" }}
            >
              {translations[lang].common.noData}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
