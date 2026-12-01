import React, { useState } from "react";
import {
  FileDown,
  RotateCcw,
  Globe,
  Sun,
  Moon,
  Layers,
  Check,
  X,
} from "lucide-react";
import type { PageId, SystemStatus } from "@/types/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface HeaderProps {
  currentPage: PageId;
  status: SystemStatus | null;
  lang: Language;
  onToggleLang: () => void;
  onResetSession: () => void;
  onToggleCleaned: () => void;
}

export function Header({
  currentPage,
  status,
  lang,
  onToggleLang,
  onResetSession,
  onToggleCleaned,
}: HeaderProps) {
  const { settings, isDark, accentHex, updateSettings } = useTheme();
  const t = translations[lang];
  const [confirmReset, setConfirmReset] = useState(false);

  const pageLabel = t.nav[currentPage] || currentPage;

  const handleQuickThemeToggle = () => {
    updateSettings({ mode: isDark ? "light" : "midnight" });
  };

  const reportUrl = `/api/dashboard/export/html?dark=${isDark}&accent=${encodeURIComponent(
    accentHex
  )}&title=${encodeURIComponent((status?.dataset_name || settings.brandName || "PyBI Studio") + (lang === "en" ? " Report" : " – Rapport"))}`;

  return (
    <header
      className="sticky top-0 z-20 flex h-14 items-center justify-between border-b px-5 backdrop-blur-md"
      style={{
        backgroundColor: isDark ? "rgba(9, 14, 27, 0.82)" : "rgba(255, 255, 255, 0.86)",
        borderColor: "var(--surface-line)",
      }}
    >
      {/* Left: Page Title & Active Dataset State */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="truncate text-sm font-semibold" style={{ color: "var(--text-main)" }}>
          {pageLabel}
        </span>

        {status?.has_data && (
          <div className="hidden sm:flex items-center gap-2">
            <Badge variant="secondary" className="font-mono text-[11px] font-normal">
              {status.dataset_name} ({status.rows.toLocaleString()} × {status.cols})
            </Badge>

            {status.recipe_steps > 0 && (
              <button
                type="button"
                onClick={onToggleCleaned}
                title={
                  lang === "en"
                    ? "Switch between Cleaned and Original dataset"
                    : "Basculer entre données nettoyées et originales"
                }
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors"
                style={{
                  borderColor: status.use_cleaned ? "var(--brand-accent)" : "var(--surface-line)",
                  backgroundColor: status.use_cleaned ? "var(--brand-accent-soft)" : "var(--surface-card-2)",
                  color: status.use_cleaned ? "var(--brand-accent)" : "var(--text-muted)",
                }}
              >
                <Layers className="h-3 w-3" />
                {status.use_cleaned ? t.common.cleanedMode : t.common.originalMode}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right: Studio Controls */}
      <div className="flex items-center gap-2">
        {status?.has_data && (
          <a
            href={reportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: "var(--surface-card)",
              borderColor: "var(--surface-line)",
              color: "var(--text-main)",
            }}
          >
            <FileDown className="h-3.5 w-3.5" style={{ color: "var(--brand-accent)" }} />
            {t.dashboard.exportHtml}
          </a>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={handleQuickThemeToggle}
          title={
            isDark
              ? lang === "en" ? "Switch to Light mode" : "Passer en mode clair"
              : lang === "en" ? "Switch to Dark mode" : "Passer en mode sombre"
          }
          className="h-8 w-8 p-0"
        >
          {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onToggleLang}
          className="h-8 gap-1.5 px-2.5 text-xs font-medium"
        >
          <Globe className="h-3.5 w-3.5" />
          <span className="uppercase">{lang}</span>
        </Button>

        {status?.has_data && (
          <>
            {confirmReset ? (
              <div className="flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5">
                <span className="px-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {lang === "en" ? "Reset?" : "Réinit. ?"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetSession();
                  }}
                  className="rounded p-1 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                  title={lang === "en" ? "Confirm reset" : "Confirmer la réinitialisation"}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-500/10"
                  title={t.common.cancel}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmReset(true)}
                className="h-8 gap-1 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{lang === "en" ? "Reset" : "Réinit."}</span>
              </Button>
            )}
          </>
        )}
      </div>
    </header>
  );
}
