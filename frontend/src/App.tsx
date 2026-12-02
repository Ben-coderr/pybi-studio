import React, { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { PageId, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language } from "@/lib/i18n";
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

const PAGES: PageId[] = ["home", "data", "quality", "prepare", "visualize", "dashboard", "insights", "ml", "settings"];
const NARROW = "(max-width: 767px)";

/** Current page lives in the URL hash (#/dashboard) so refresh, Back and bookmarks work. */
function pageFromHash(): PageId {
  const id = window.location.hash.replace(/^#\/?/, "") as PageId;
  return PAGES.includes(id) ? id : "home";
}

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = window.localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [currentPage, setPageState] = useState<PageId>(pageFromHash);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [lang, setLang] = useState<Language>(() => readStored<Language>("pybi.lang", ["en", "fr"], "en"));
  const [collapsed, setCollapsed] = useState(() => window.matchMedia(NARROW).matches);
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

  // URL hash <-> page
  const setCurrentPage = useCallback((page: PageId) => {
    if (pageFromHash() !== page) window.location.hash = `/${page}`;
    setPageState(page);
  }, []);
  useEffect(() => {
    const onHash = () => setPageState(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // A data page opened from a bookmark with no dataset loaded falls back to Overview.
  useEffect(() => {
    if (status && !status.has_data && !["home", "data", "settings"].includes(currentPage)) setCurrentPage("home");
  }, [status, currentPage, setCurrentPage]);

  // Phones / narrow windows: keep the sidebar as an icon rail so content has room.
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const onChange = () => mq.matches && setCollapsed(true);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("pybi.lang", lang);
    } catch {
      /* private mode: language just isn't remembered */
    }
    document.documentElement.lang = lang;
  }, [lang]);

  const handleToggleLang = () => {
    setLang((prev) => (prev === "en" ? "fr" : "en"));
  };

  const handleResetSession = async () => {
    const question =
      lang === "en"
        ? "Clear the dataset, recipe, dashboard and models? This cannot be undone."
        : "Effacer le jeu de données, la recette, le tableau de bord et les modèles ? Action irréversible.";
    if (!window.confirm(question)) return;
    try {
      await api.resetSession();
      await refreshStatus();
      setCurrentPage("home");
      notify(lang === "en" ? "Session cleared." : "Session réinitialisée.", "info");
    } catch (e: any) {
      notify(e.message || translations[lang].shared.errors.resetFailed, "error");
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
      notify(e.message || translations[lang].shared.errors.toggleFailed, "error");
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
