import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import type { AppSettings } from "@/types/api";
import { api } from "./api";

export type ThemeMode = "light" | "dark";

/**
 * Brand tokens ("honest analyst"): paper & ink surfaces, one teal signal colour
 * for trustworthy results, amber/red reserved for warnings and stops.
 * Chart colours are a fixed, colour-blind-checked order (see core/charts.py PALETTE);
 * dark mode uses re-stepped versions of the same hues, not a different palette.
 */
const THEMES = {
  light: {
    bg: "#f7f5f0", side: "#fbfaf6", card: "#fffdf9", card2: "#f1eee7", line: "#e4dfd5",
    text: "#1c2430", muted: "#5b6573",
    ink: "#1c2430", signal: "#0f766e", warn: "#b45309", stop: "#b91c1c",
    chart: ["#0a8f80", "#3563c9", "#a8457e", "#9a7b0a", "#6d5bd0", "#4f7d2c"],
  },
  dark: {
    bg: "#12171e", side: "#151b23", card: "#1b222c", card2: "#222b37", line: "#2b3440",
    text: "#e8e6e1", muted: "#9aa3ae",
    ink: "#e8e6e1", signal: "#2bb3a1", warn: "#e3a03f", stop: "#ef6b6b",
    chart: ["#2bb3a1", "#6b93e8", "#d57aa9", "#b8952e", "#9a8cf0", "#7fae55"],
  },
} as const;

export const CHART_PALETTE_LIGHT = THEMES.light.chart;
export const CHART_PALETTE_DARK = THEMES.dark.chart;

/** Older saved settings used four theme names; anything that isn't "light" is dark. */
function normalizeMode(mode: unknown): ThemeMode {
  return mode === "light" || mode === undefined || mode === null ? "light" : "dark";
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  mode: "light",
  previewRows: 25,
  decimals: 2,
  defaultSeed: 42,
  defaultTestSplit: 20,
};

interface ToastItem {
  id: string;
  message: string;
  kind: "success" | "error" | "info";
}

interface ThemeContextValue {
  settings: AppSettings;
  isDark: boolean;
  /** First chart colour for the current mode (single-series charts). */
  accentHex: string;
  /** Fixed categorical chart colours for the current mode. */
  chartPalette: readonly string[];
  updateSettings: (partial: Partial<AppSettings>, persist?: boolean) => Promise<void>;
  resetSettings: () => Promise<void>;
  notify: (message: string, kind?: "success" | "error" | "info") => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyCssVariables(settings: AppSettings) {
  const mode = normalizeMode(settings.mode);
  const p = THEMES[mode];
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark");
  const vars: Record<string, string> = {
    "--surface-bg": p.bg,
    "--surface-side": p.side,
    "--surface-card": p.card,
    "--surface-card-2": p.card2,
    "--surface-line": p.line,
    "--text-main": p.text,
    "--text-muted": p.muted,
    "--brand-ink": p.ink,
    "--brand-signal": p.signal,
    "--brand-accent": p.signal,
    "--brand-accent-soft": `${p.signal}1f`,
    "--status-ok": p.signal,
    "--status-warn": p.warn,
    "--status-stop": p.stop,
  };
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  document.title = "PyBI Studio — data you can trust";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const local = localStorage.getItem("pybi_settings_v3");
      if (local) {
        const parsed = { ...DEFAULT_APP_SETTINGS, ...JSON.parse(local) };
        return { ...parsed, mode: normalizeMode(parsed.mode) };
      }
    } catch {
      // ignore localStorage failure
    }
    return DEFAULT_APP_SETTINGS;
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    applyCssVariables(settings);
  }, [settings]);

  useEffect(() => {
    api
      .getSettings()
      .then((serverSettings) => {
        if (serverSettings) {
          const merged = { ...DEFAULT_APP_SETTINGS, ...serverSettings, mode: normalizeMode(serverSettings.mode) };
          setSettings(merged);
          localStorage.setItem("pybi_settings_v3", JSON.stringify(merged));
        }
      })
      .catch(() => {
        // Offline or initial start
      });
  }, []);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>, persist = true) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        try {
          localStorage.setItem("pybi_settings_v3", JSON.stringify(next));
        } catch {
          // ignore
        }
        if (persist) {
          api.saveSettings(next).catch(() => {});
        }
        return next;
      });
    },
    []
  );

  const resetSettings = useCallback(async () => {
    await updateSettings(DEFAULT_APP_SETTINGS, true);
  }, [updateSettings]);

  const notify = useCallback((message: string, kind: "success" | "error" | "info" = "success") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const isDark = normalizeMode(settings.mode) === "dark";
  const chartPalette = isDark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT;
  const accentHex = chartPalette[0];

  return (
    <ThemeContext.Provider value={{ settings, isDark, accentHex, chartPalette, updateSettings, resetSettings, notify }}>
      {children}

      {/* Global Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-2"
            style={{
              backgroundColor: "var(--surface-card)",
              borderColor:
                toast.kind === "error"
                  ? "var(--status-stop)"
                  : toast.kind === "info"
                  ? "var(--surface-line)"
                  : "var(--status-ok)",
              color: "var(--text-main)",
            }}
          >
            {toast.kind === "success" && <CheckCircle2 className="h-4 w-4 flex-shrink-0" style={{ color: "var(--status-ok)" }} />}
            {toast.kind === "error" && <AlertTriangle className="h-4 w-4 flex-shrink-0" style={{ color: "var(--status-stop)" }} />}
            {toast.kind === "info" && <Info className="h-4 w-4 flex-shrink-0" style={{ color: "var(--text-muted)" }} />}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
