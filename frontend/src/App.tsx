import React, { useEffect, useState } from "react";
import { Sidebar, PageId } from "./components/Sidebar";
import { Header } from "./components/Header";
import { HomePage } from "./pages/HomePage";
import { DataPage } from "./pages/DataPage";
import { QualityPage } from "./pages/QualityPage";
import { PreparePage } from "./pages/PreparePage";
import { VisualizePage } from "./pages/VisualizePage";
import { DashboardPage } from "./pages/DashboardPage";
import { InsightsPage } from "./pages/InsightsPage";
import { MLPage } from "./pages/MLPage";
import { api, SystemStatus } from "./lib/api";
import { Language } from "./lib/i18n";
import { cn } from "./lib/utils";

export function App() {
  const [currentPage, setCurrentPage] = useState<PageId>("home");
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [lang, setLang] = useState<Language>("en");
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return localStorage.getItem("pybi_sidebar_collapsed") === "true";
  });

  const refreshStatus = async () => {
    try {
      const s = await api.getStatus();
      setStatus(s);
    } catch (err) {
      console.error("Failed to fetch system status:", err);
    }
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("pybi_sidebar_collapsed", String(next));
      return next;
    });
  };

  const handleToggleLang = () => {
    setLang((prev) => (prev === "en" ? "fr" : "en"));
  };

  const handleResetSession = async () => {
    if (confirm("Reset current dataset session and all configurations?")) {
      await api.resetSession();
      await refreshStatus();
      setCurrentPage("home");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50/70 text-zinc-950 font-sans antialiased dark:bg-zinc-950 dark:text-zinc-50">
      {/* Shrinkable & Collapsible Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onSelectPage={setCurrentPage}
        status={status}
        lang={lang}
        isCollapsed={isCollapsed}
        onToggleCollapse={handleToggleCollapse}
      />

      {/* Main Content Area (smooth margin transition when sidebar expands/collapses) */}
      <div
        className={cn(
          "flex flex-col min-h-screen transition-all duration-300 ease-in-out",
          isCollapsed ? "pl-16" : "pl-64"
        )}
      >
        <Header
          currentPage={currentPage}
          status={status}
          lang={lang}
          isCollapsed={isCollapsed}
          onToggleCollapse={handleToggleCollapse}
          onToggleLang={handleToggleLang}
          onResetSession={handleResetSession}
        />

        <main className="flex-1 px-8 py-8 max-w-7xl w-full mx-auto animate-in fade-in duration-200">
          {currentPage === "home" && (
            <HomePage
              lang={lang}
              onNavigate={setCurrentPage}
              onDatasetLoaded={refreshStatus}
            />
          )}

          {currentPage === "data" && (
            <DataPage
              lang={lang}
              onDatasetLoaded={refreshStatus}
            />
          )}

          {currentPage === "quality" && (
            <QualityPage
              lang={lang}
              onNavigate={setCurrentPage}
              onRecipeUpdated={refreshStatus}
            />
          )}

          {currentPage === "prepare" && (
            <PreparePage
              lang={lang}
              onRecipeChanged={refreshStatus}
            />
          )}

          {currentPage === "visualize" && (
            <VisualizePage
              lang={lang}
              onChartPinned={refreshStatus}
            />
          )}

          {currentPage === "dashboard" && (
            <DashboardPage
              lang={lang}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === "insights" && (
            <InsightsPage
              lang={lang}
              onNavigate={setCurrentPage}
              onChartPinned={refreshStatus}
            />
          )}

          {currentPage === "ml" && (
            <MLPage
              lang={lang}
              onNavigate={setCurrentPage}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
