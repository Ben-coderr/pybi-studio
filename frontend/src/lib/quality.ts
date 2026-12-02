import type { QualitySuggestion } from "@/types/api";
import type { Language } from "@/lib/i18n";

/**
 * Health score bands, shared by the Overview and Data Quality pages so both
 * always agree on what "good" means. Colours are the brand status tokens.
 */
export type HealthLevel = "good" | "fair" | "poor";

export function healthLevel(score: number): HealthLevel {
  if (score >= 85) return "good";
  if (score >= 65) return "fair";
  return "poor";
}

export const HEALTH_COLOR: Record<HealthLevel, string> = {
  good: "var(--status-ok)",
  fair: "var(--status-warn)",
  poor: "var(--status-stop)",
};

const fmt = (v: unknown) =>
  typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : String(v ?? "");
const SEVERITY_FR: Record<string, string> = { high: "élevée", medium: "moyenne", low: "faible" };

/** French wording for a quality suggestion; the backend only sends English text. */
export function suggestionText(
  s: QualitySuggestion,
  lang: Language,
): { title: string; message: string; severity: string } {
  if (lang === "en") return { title: s.title || s.issue_type, message: s.message, severity: s.severity };
  const k = s.kwargs || {};
  const p = (s.action_params || {}) as Record<string, any>;
  const col = `'${k.column ?? s.column ?? ""}'`;
  const n = Number(k.count ?? 0);
  const pl = n > 1 ? "s" : "";
  let title = s.title;
  let message = s.message;
  switch (s.issue_type) {
    case "duplicates":
      title = `Supprimer ${fmt(n)} ligne${pl} en double`;
      message = `${fmt(n)} enregistrement${pl} identique${pl} trouvé${pl} (${fmt(k.pct)} % du jeu de données).`;
      break;
    case "casing":
      title = `Uniformiser la casse dans ${col}`;
      message = `${fmt(k.extra)} variante${Number(k.extra) > 1 ? "s" : ""} ne diffèrent que par la casse ou les espaces.`;
      break;
    case "constant":
      title = `Supprimer la colonne constante ${col}`;
      message = `La colonne ${col} ne contient qu'une seule valeur.`;
      break;
    case "missing":
      if (s.action_type === "drop_columns" || p.op === "drop_columns") {
        title = `Supprimer la colonne peu remplie ${col}`;
        message = `${fmt(k.pct)} % des valeurs de ${col} sont manquantes.`;
      } else if (p.strategy === "median") {
        title = `Remplacer les valeurs manquantes de ${col} par la médiane (${fmt(k.val)})`;
        message = `${fmt(n)} valeur${pl} numérique${pl} manquante${pl} dans ${col}.`;
      } else if (p.strategy === "mode") {
        title = `Remplacer les valeurs manquantes de ${col} par la valeur la plus fréquente ('${k.val}')`;
        message = `${fmt(n)} valeur${pl} manquante${pl} dans ${col}.`;
      } else {
        title = `Supprimer les lignes sans ${col}`;
        message = `${fmt(n)} ligne${pl} sans valeur dans ${col}.`;
      }
      break;
    case "outliers":
      title = `Écrêter ${fmt(n)} valeur${pl} extrême${pl} dans ${col}`;
      message =
        `${fmt(n)} valeur${pl} hors de la plage attendue [${fmt(k.lower)} ; ${fmt(k.upper)}]. ` +
        "Vérifiez qu'il s'agit d'erreurs avant d'écrêter : de vraies valeurs extrêmes (grosses commandes, produits haut de gamme) sont informatives.";
      break;
  }
  return { title, message, severity: SEVERITY_FR[s.severity] ?? s.severity };
}
