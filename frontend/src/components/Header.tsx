import React from "react";
import { Download, Globe, RotateCcw } from "lucide-react";
import { Button } from "./ui/Button";
import { Badge } from "./ui/Badge";
import type { SystemStatus } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";

interface HeaderProps {
  status: SystemStatus | null;
  lang: Language;
  onToggleLang: () => void;
  onResetSession: () => void;
}

export function Header({ status, lang, onToggleLang, onResetSession }: HeaderProps) {
  const t = translations[lang];

  const handleExportHTML = () => {
    if (!status?.has_data) return;
    window.open("/api/dashboard/export/html", "_blank");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-zinc-200 bg-white/95 px-8 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="flex items-center space-x-3">
        <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {t.common.appName}
        </h1>
        <span className="text-xs text-zinc-400">|</span>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {t.common.appSubtitle}
        </span>
      </div>

      <div className="flex items-center space-x-3">
        {status?.has_data ? (
          <Badge variant="outline" className="hidden sm:inline-flex bg-zinc-50 dark:bg-zinc-900 text-xs font-normal">
            {status.dataset_name} ({status.rows} × {status.cols})
          </Badge>
        ) : null}

        {/* Language Switcher */}
        <Button
          variant="outline"
          size="sm"
          onClick={onToggleLang}
          className="h-8 space-x-1.5 text-xs text-zinc-700 dark:text-zinc-300"
        >
          <Globe className="h-3.5 w-3.5 text-zinc-500" />
          <span className="font-semibold uppercase">{lang}</span>
        </Button>

        {/* Export HTML Standalone */}
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportHTML}
          disabled={!status?.has_data}
          className="h-8 space-x-1.5 text-xs"
        >
          <Download className="h-3.5 w-3.5 text-zinc-500" />
          <span className="hidden sm:inline">{t.dashboard.exportHtml}</span>
        </Button>

        {/* Reset Session */}
        {status?.has_data ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetSession}
            className="h-8 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            title="Reset dataset session"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>
    </header>
  );
}
