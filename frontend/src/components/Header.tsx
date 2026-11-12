import React from "react";
import {
  Download,
  Globe,
  RotateCcw,
  PanelLeft,
  ChevronRight,
  Database,
  FileCode,
} from "lucide-react";
import { Button } from "./ui/Button";
import { Badge } from "./ui/Badge";
import type { SystemStatus } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";
import type { PageId } from "./Sidebar";

interface HeaderProps {
  currentPage: PageId;
  status: SystemStatus | null;
  lang: Language;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onToggleLang: () => void;
  onResetSession: () => void;
}

export function Header({
  currentPage,
  status,
  lang,
  isCollapsed,
  onToggleCollapse,
  onToggleLang,
  onResetSession,
}: HeaderProps) {
  const t = translations[lang];

  const pageNames: Record<PageId, string> = {
    home: t.nav.home,
    data: t.nav.data,
    quality: t.nav.quality,
    prepare: t.nav.prepare,
    visualize: t.nav.visualize,
    dashboard: t.nav.dashboard,
    insights: t.nav.insights,
    ml: t.nav.ml,
  };

  const handleExportHTML = () => {
    if (!status?.has_data) return;
    window.open("/api/dashboard/export/html", "_blank");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-zinc-200/80 bg-white/80 px-6 backdrop-blur-md transition-all dark:border-zinc-800/80 dark:bg-zinc-950/80">
      {/* Left: Sidebar Toggle & Breadcrumbs */}
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleCollapse}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition-colors shadow-xs"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        {/* Breadcrumb Navigation */}
        <div className="flex items-center space-x-2 text-xs">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            PyBI Studio
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          <span className="font-medium text-zinc-600 dark:text-zinc-400">
            {pageNames[currentPage]}
          </span>
        </div>
      </div>

      {/* Right: Quick Actions & Status */}
      <div className="flex items-center space-x-2.5">
        {status?.has_data ? (
          <div className="hidden sm:flex items-center space-x-2 rounded-full border border-zinc-200/90 bg-zinc-50/80 px-3 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-900/60 shadow-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[140px]">
              {status.dataset_name}
            </span>
            <span className="text-zinc-400">|</span>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {status.rows.toLocaleString()} × {status.cols}
            </span>
          </div>
        ) : null}

        {/* Language Switcher */}
        <Button
          variant="outline"
          size="sm"
          onClick={onToggleLang}
          className="h-8 space-x-1.5 text-xs text-zinc-700 dark:text-zinc-300 shadow-xs"
        >
          <Globe className="h-3.5 w-3.5 text-zinc-500" />
          <span className="font-semibold uppercase tracking-wider text-[11px]">
            {lang}
          </span>
        </Button>

        {/* Export HTML Standalone */}
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportHTML}
          disabled={!status?.has_data}
          className="h-8 space-x-1.5 text-xs shadow-xs"
        >
          <FileCode className="h-3.5 w-3.5 text-zinc-500" />
          <span className="hidden md:inline">{t.dashboard.exportHtml}</span>
        </Button>

        {/* Reset Session */}
        {status?.has_data ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetSession}
            className="h-8 w-8 p-0 text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            title="Reset dataset session"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>
    </header>
  );
}
