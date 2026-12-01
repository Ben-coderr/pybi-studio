import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import type { AppSettings } from "@/types/api";
import { api } from "./api";

export type ThemeMode = "light" | "midnight" | "slate" | "black";

export const ACCENT_COLORS: Record<string, string> = {
  Indigo: "#6366f1",
  Cyan: "#06b6d4",
  Emerald: "#10b981",
  Amber: "#f59e0b",
  Rose: "#f43f5e",
  Violet: "#8b5cf6",
  Orange: "#f97316",
  Teal: "#14b8a6",
};

const THEME_PALETTES: Record<
  ThemeMode,
  {
    isDark: boolean;
    bg: string;
    side: string;
    card: string;
    card2: string;
    line: string;
    text: string;
    muted: string;
  }
> = {
  light: {
    isDark: false,
    bg: "#f8fafc",
    side: "#ffffff",
    card: "#ffffff",
    card2: "#f1f5f9",
    line: "#e2e8f0",
    text: "#0f172a",
    muted: "#64748b",
  },
  midnight: {
    isDark: true,
    bg: "#090e1b",
    side: "#0c1424",
    card: "#131e31",
    card2: "#18243a",
    line: "#25334a",
    text: "#edf3ff",
    muted: "#9aa8bf",
  },
  slate: {
    isDark: true,
    bg: "#11161f",
    side: "#0d1117",
    card: "#18202c",
    card2: "#202a3a",
    line: "#2d394b",
    text: "#f1f5f9",
    muted: "#94a3b8",
  },
  black: {
    isDark: true,
    bg: "#000000",
    side: "#050507",
    card: "#0d0d11",
    card2: "#16161d",
    line: "#262630",
    text: "#fafafa",
    muted: "#a1a1aa",
  },
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  mode: "light",
  accent: "Indigo",
  brandName: "PyBI Studio",
  brandTagline: "BI · ML Analytics",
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
  accentHex: string;
  updateSettings: (partial: Partial<AppSettings>, persist?: boolean) => Promise<void>;
  resetSettings: () => Promise<void>;
  notify: (message: string, kind?: "success" | "error" | "info") => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyCssVariables(settings: AppSettings) {
  const mode = THEME_PALETTES[settings.mode] ? settings.mode : "light";
  const p = THEME_PALETTES[mode];
  const accentHex = ACCENT_COLORS[settings.accent] || ACCENT_COLORS.Indigo;

  const root = document.documentElement;
  root.classList.toggle("dark", p.isDark);
  root.style.setProperty("--surface-bg", p.bg);
  root.style.setProperty("--surface-side", p.side);
  root.style.setProperty("--surface-card", p.card);
  root.style.setProperty("--surface-card-2", p.card2);
  root.style.setProperty("--surface-line", p.line);
  root.style.setProperty("--text-main", p.text);
  root.style.setProperty("--text-muted", p.muted);
  root.style.setProperty("--brand-accent", accentHex);
  root.style.setProperty("--brand-accent-soft", `${accentHex}20`);
  document.title = `${settings.brandName} — ${settings.brandTagline}`;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const local = localStorage.getItem("pybi_settings_v3");
      if (local) return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(local) };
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
          const merged = { ...DEFAULT_APP_SETTINGS, ...serverSettings };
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

  const isDark = THEME_PALETTES[settings.mode]?.isDark ?? false;
  const accentHex = ACCENT_COLORS[settings.accent] || ACCENT_COLORS.Indigo;

  return (
    <ThemeContext.Provider value={{ settings, isDark, accentHex, updateSettings, resetSettings, notify }}>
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
                  ? "#f43f5e"
                  : toast.kind === "info"
                  ? "var(--brand-accent)"
                  : "#10b981",
              color: "var(--text-main)",
            }}
          >
            {toast.kind === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />}
            {toast.kind === "error" && <AlertTriangle className="h-4 w-4 text-rose-500 flex-shrink-0" />}
            {toast.kind === "info" && <Info className="h-4 w-4 flex-shrink-0" style={{ color: "var(--brand-accent)" }} />}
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
