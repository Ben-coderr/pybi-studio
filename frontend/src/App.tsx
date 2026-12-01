import React, { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { PageId, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { HomePage } from "@/pages/HomePage";
import { DataPage } from "@/pages/DataPage";
import { QualityPage } from "@/pages/QualityPage";
import { PreparePage } from "@/pages/PreparePage";
import { VisualizePage } from "@/pages/VisualizePage";
import { DashboardPage } from "@/pages/DashboardPage";
import { InsightsPage } from "@/pages/InsightsPage";
import { MLPage } from "@/pages/MLPage";
import { SettingsPage } from "@/pages/SettingsPage";

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageId>("home");
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [lang, setLang] = useState<Language>("en");
  const [collapsed, setCollapsed] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const { notify } = useTheme();

  const refreshStatus = useCallback(async () => {
    try {
      const s = await api.getStatus();
      setStatus(s);
    } catch {
      // Backend might be restarting momentarily
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const handleToggleLang = () => {
    setLang((prev) => (prev === "en" ? "fr" : "en"));
  };

  const handleResetSession = async () => {
    try {
      await api.resetSession();
      await refreshStatus();
      setCurrentPage("home");
      notify(lang === "en" ? "Session cleared." : "Session réinitialisée.", "info");
    } catch (e: any) {
      notify(e.message || "Reset failed", "error");
    }
  };

  const handleToggleCleaned = async () => {
    if (!status?.has_data) return;
    try {
      const next = !status.use_cleaned;
      await api.toggleCleaned(next);
      await refreshStatus();
      notify(
        next
          ? lang === "en"
            ? "Switched to Cleaned dataset."
            : "Affichage des données nettoyées."
          : lang === "en"
          ? "Switched to Original dataset."
          : "Affichage des données originales.",
        "info"
      );
    } catch (e: any) {
      notify(e.message || "Toggle failed", "error");
    }
  };

  const renderPage = () => {
    if (loadingStatus) {
      return (
        <div className="flex h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand-accent)" }} />
        </div>
      );
    }

    switch (currentPage) {
      case "home":
        return <HomePage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "data":
        return <DataPage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "quality":
        return <QualityPage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "prepare":
        return <PreparePage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "visualize":
        return <VisualizePage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "dashboard":
        return <DashboardPage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "insights":
        return <InsightsPage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "ml":
        return <MLPage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
      case "settings":
        return <SettingsPage status={status} lang={lang} onResetSession={handleResetSession} />;
      default:
        return <HomePage status={status} lang={lang} onRefreshStatus={refreshStatus} onNavigate={setCurrentPage} />;
    }
  };

  return (
    <div
      className="flex h-screen w-full overflow-hidden font-sans"
      style={{ backgroundColor: "var(--surface-bg)", color: "var(--text-main)" }}
    >
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        status={status}
        lang={lang}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
      />

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <Header
          currentPage={currentPage}
          status={status}
          lang={lang}
          onToggleLang={handleToggleLang}
          onResetSession={handleResetSession}
          onToggleCleaned={handleToggleCleaned}
        />

        <main className="flex-1 overflow-y-auto p-5 sm:p-7">
          <div className="mx-auto max-w-7xl">{renderPage()}</div>
        </main>
      </div>
    </div>
  );
}
