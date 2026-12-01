import React from "react";
import { Palette, Sparkles, Sliders, RotateCcw, Check } from "lucide-react";
import type { SystemStatus } from "@/types/api";
import { translations, type Language } from "@/lib/i18n";
import { ACCENT_COLORS, useTheme, type ThemeMode } from "@/lib/theme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

interface SettingsPageProps {
  status: SystemStatus | null;
  lang: Language;
  onResetSession: () => Promise<void>;
}

const THEME_CARDS: Array<{
  id: ThemeMode;
  label: string;
  desc: string;
  bg: string;
  card: string;
  text: string;
}> = [
  { id: "light", label: "Studio Light", desc: "Crisp daylight white", bg: "#f8fafc", card: "#ffffff", text: "#0f172a" },
  { id: "midnight", label: "Midnight Navy", desc: "Deep analytical navy", bg: "#090e1b", card: "#131e31", text: "#edf3ff" },
  { id: "slate", label: "Graphite Slate", desc: "Balanced cool gray", bg: "#11161f", card: "#18202c", text: "#f1f5f9" },
  { id: "black", label: "Obsidian Black", desc: "High-contrast OLED", bg: "#000000", card: "#0d0d11", text: "#fafafa" },
];

export function SettingsPage({ status, lang, onResetSession }: SettingsPageProps) {
  const t = translations[lang];
  const { settings, updateSettings, resetSettings, notify } = useTheme();

  const handleSave = async () => {
    await updateSettings(settings, true);
    notify(lang === "en" ? "Settings saved to workspace." : "Paramètres enregistrés.", "success");
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.settings.title}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t.settings.subtitle}
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => resetSettings()} className="gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" />
            {lang === "en" ? "Restore Defaults" : "Défauts"}
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            className="gap-1.5"
            style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
          >
            <Check className="h-3.5 w-3.5" />
            {t.common.save}
          </Button>
        </div>
      </div>

      {/* Theme Mode Picker */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
            {lang === "en" ? "Studio Appearance Theme" : "Thème Visuel"}
          </CardTitle>
          <CardDescription>
            {lang === "en"
              ? "Applied instantly across all cards, sidebars, tables, and Plotly visualizations."
              : "Appliqué en direct à l'interface et aux graphiques Plotly."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {THEME_CARDS.map((card) => {
              const selected = settings.mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => updateSettings({ mode: card.id })}
                  className="rounded-xl border p-3 text-left transition-all"
                  style={{
                    backgroundColor: card.bg,
                    borderColor: selected ? "var(--brand-accent)" : "var(--surface-line)",
                    boxShadow: selected ? "0 0 0 2px var(--brand-accent)" : undefined,
                    color: card.text,
                  }}
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="h-6 w-12 rounded border border-white/10" style={{ backgroundColor: card.card }} />
                    {selected && (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: "var(--brand-accent)" }}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold">{t.settings.themes[card.id]?.label ?? card.label}</div>
                  <div className="text-[10px] opacity-70">{t.settings.themes[card.id]?.desc ?? card.desc}</div>
                </button>
              );
            })}
          </div>

          {/* 8-Color Accent Swatches */}
          <div>
            <div className="mb-2 text-xs font-semibold">
              {lang === "en" ? "Primary Accent Color" : "Couleur d'Accentuation"}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {Object.entries(ACCENT_COLORS).map(([name, hex]) => {
                const active = settings.accent === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => updateSettings({ accent: name })}
                    className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all"
                    style={{
                      borderColor: active ? hex : "var(--surface-line)",
                      backgroundColor: active ? `${hex}1f` : "var(--surface-card-2)",
                    }}
                  >
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: hex }} />
                    <span>{t.settings.accents[name] ?? name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Branding & Analytics Defaults */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
              {lang === "en" ? "Workspace Branding" : "Identité du Studio"}
            </CardTitle>
            <CardDescription>
              {lang === "en"
                ? "Customize the brand title shown in the sidebar and HTML reports."
                : "Personnalisez le nom affiché dans la barre latérale et les rapports."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">{lang === "en" ? "Studio Name" : "Nom"}</label>
              <Input
                value={settings.brandName}
                onChange={(e) => updateSettings({ brandName: e.target.value }, false)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{lang === "en" ? "Tagline" : "Sous-titre"}</label>
              <Input
                value={settings.brandTagline}
                onChange={(e) => updateSettings({ brandTagline: e.target.value }, false)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sliders className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
              {lang === "en" ? "Explorer & ML Defaults" : "Paramètres par Défaut"}
            </CardTitle>
            <CardDescription>
              {lang === "en"
                ? "Configure pagination size, numeric precision, and default ML split."
                : "Taille des pages d'aperçu, décimales et paramètres ML par défaut."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">{lang === "en" ? "Preview Page Size" : "Lignes par page d'aperçu"}</label>
              <Select
                value={String(settings.previewRows)}
                onChange={(e) => updateSettings({ previewRows: Number(e.target.value) })}
              >
                {[10, 25, 50, 100].map((v) => (
                  <option key={v} value={v}>
                    {v} {t.common.rows}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{lang === "en" ? "Display Decimals" : "Décimales affichées"}</label>
              <Select
                value={String(settings.decimals)}
                onChange={(e) => updateSettings({ decimals: Number(e.target.value) })}
              >
                {[0, 1, 2, 3, 4].map((v) => (
                  <option key={v} value={v}>
                    {v} {lang === "en" ? "decimals" : "décimales"}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{lang === "en" ? "ML Random Seed" : "Graine aléatoire ML"}</label>
              <Input
                type="number"
                value={settings.defaultSeed}
                onChange={(e) => updateSettings({ defaultSeed: Number(e.target.value) || 42 })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{lang === "en" ? "Test Split (%)" : "Part de test (%)"}</label>
              <Input
                type="number"
                min={10}
                max={40}
                value={settings.defaultTestSplit}
                onChange={(e) => updateSettings({ defaultTestSplit: Math.min(40, Math.max(10, Number(e.target.value) || 20)) })}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Session Info */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="text-xs" style={{ color: "var(--text-muted)" }}>
            {lang === "en" ? "Active Dataset:" : "Jeu de données actif :"}{" "}
            <strong className="text-[var(--text-main)]">
              {status?.has_data ? `${status.dataset_name} (${status.rows.toLocaleString()} × ${status.cols})` : lang === "en" ? "None" : "Aucun"}
            </strong>
          </div>
          {status?.has_data && (
            <Button variant="destructive" size="sm" onClick={onResetSession}>
              {lang === "en" ? "Clear Active Session" : "Réinitialiser Session"}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
