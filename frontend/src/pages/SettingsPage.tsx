import React from "react";
import { Palette, Sliders, RotateCcw, Check } from "lucide-react";
import type { SystemStatus } from "@/types/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

interface SettingsPageProps {
  status: SystemStatus | null;
  lang: Language;
  onResetSession: () => Promise<void>;
}

const MODE_CARDS: Array<{ id: ThemeMode; bg: string; card: string; ink: string; signal: string }> = [
  { id: "light", bg: "#f7f5f0", card: "#fffdf9", ink: "#1c2430", signal: "#0f766e" },
  { id: "dark", bg: "#12171e", card: "#1b222c", ink: "#e8e6e1", signal: "#2bb3a1" },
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
            style={{ backgroundColor: "var(--brand-signal)", color: "#ffffff" }}
          >
            <Check className="h-3.5 w-3.5" />
            {t.common.save}
          </Button>
        </div>
      </div>

      {/* Appearance: the brand has fixed colours; only light/dark is a preference */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="h-4 w-4" style={{ color: "var(--brand-signal)" }} />
            {lang === "en" ? "Appearance" : "Apparence"}
          </CardTitle>
          <CardDescription>
            {lang === "en"
              ? "Light or dark. Chart colours stay the same hues in both, re-stepped for readability."
              : "Clair ou sombre. Les graphiques gardent les mêmes teintes, ajustées pour rester lisibles."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid max-w-md grid-cols-2 gap-3">
            {MODE_CARDS.map((card) => {
              const selected = settings.mode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateSettings({ mode: card.id })}
                  className="rounded-xl border p-3 text-left transition-all"
                  style={{
                    backgroundColor: card.bg,
                    borderColor: selected ? "var(--brand-signal)" : "var(--surface-line)",
                    boxShadow: selected ? "0 0 0 2px var(--brand-signal)" : undefined,
                    color: card.ink,
                  }}
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex h-6 w-14 items-end gap-1 rounded border px-1.5 pb-1" style={{ backgroundColor: card.card, borderColor: "rgba(127,127,127,0.2)" }}>
                      <span className="h-2 w-1.5 rounded-sm" style={{ backgroundColor: card.ink }} />
                      <span className="h-3.5 w-1.5 rounded-sm" style={{ backgroundColor: card.ink }} />
                      <span className="h-3 w-1.5 rounded-sm" style={{ backgroundColor: card.signal }} />
                    </div>
                    {selected && <Check className="h-4 w-4" style={{ color: card.signal }} />}
                  </div>
                  <div className="text-xs font-semibold">
                    {card.id === "light" ? (lang === "en" ? "Light" : "Clair") : lang === "en" ? "Dark" : "Sombre"}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div>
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
