import React, { useCallback, useEffect, useState } from "react";
import {
  Wrench,
  Undo2,
  Trash2,
  Download,
  Upload,
  ArrowUp,
  ArrowDown,
  Power,
  Plus,
  Loader2,
  Layers,
} from "lucide-react";
import type { PageId, PreviewResponse, RecipeTimeline, SchemaColumn, SystemStatus } from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";

interface PreparePageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function PreparePage({ status, lang, onRefreshStatus, onNavigate }: PreparePageProps) {
  const t = translations[lang];
  const { settings, notify } = useTheme();

  const [timeline, setTimeline] = useState<RecipeTimeline | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);

  // Transform states
  const [dropNaCol, setDropNaCol] = useState("(all)");
  const [fillNaCol, setFillNaCol] = useState("(all)");
  const [fillStrategy, setFillStrategy] = useState("median");
  const [fillCustomVal, setFillCustomVal] = useState("");
  const [dupSubset, setDupSubset] = useState("(all)");

  const [filterCol, setFilterCol] = useState("");
  const [filterOp, setFilterOp] = useState("eq");
  const [filterVal, setFilterVal] = useState("");

  const [renameCol, setRenameCol] = useState("");
  const [renameTo, setRenameTo] = useState("");
  const [dropCol, setDropCol] = useState("");
  const [castCol, setCastCol] = useState("");
  const [castTarget, setCastTarget] = useState("numeric");
  const [replaceCol, setReplaceCol] = useState("");
  const [replaceOld, setReplaceOld] = useState("");
  const [replaceNew, setReplaceNew] = useState("");
  const [stripCol, setStripCol] = useState("");
  const [stripCase, setStripCase] = useState("none");

  const [outlierCol, setOutlierCol] = useState("");
  const [outlierFactor, setOutlierFactor] = useState("1.5");
  const [binCol, setBinCol] = useState("");
  const [binCount, setBinCount] = useState("5");
  const [binNewCol, setBinNewCol] = useState("");

  const [mathColA, setMathColA] = useState("");
  const [mathOp, setMathOp] = useState("add");
  const [mathColB, setMathColB] = useState("");
  const [mathConstB, setMathConstB] = useState("");
  const [mathNewCol, setMathNewCol] = useState("");
  const [dateCol, setDateCol] = useState("");
  const [datePart, setDatePart] = useState("month");
  const [dateNewCol, setDateNewCol] = useState("");

  const loadAll = useCallback(async () => {
    if (!status?.has_data) return;
    try {
      const [rec, sch, prev] = await Promise.all([
        api.getRecipe(),
        api.getSchema(),
        api.getPreview({ page: 1, page_size: Math.min(20, settings.previewRows || 20) }),
      ]);
      setTimeline(rec);
      setSchema(sch);
      setPreview(prev);

      if (sch.length > 0) {
        const first = sch[0].name;
        const numFirst = sch.find((c) => c.sem_type === "numeric")?.name || first;
        const dtFirst = sch.find((c) => c.sem_type === "datetime")?.name || first;
        setFilterCol((v) => (v && sch.some((c) => c.name === v) ? v : first));
        setRenameCol((v) => (v && sch.some((c) => c.name === v) ? v : first));
        setDropCol((v) => (v && sch.some((c) => c.name === v) ? v : first));
        setCastCol((v) => (v && sch.some((c) => c.name === v) ? v : first));
        setReplaceCol((v) => (v && sch.some((c) => c.name === v) ? v : first));
        setStripCol((v) => (v && sch.some((c) => c.name === v) ? v : first));
        setOutlierCol((v) => (v && sch.some((c) => c.name === v) ? v : numFirst));
        setBinCol((v) => (v && sch.some((c) => c.name === v) ? v : numFirst));
        setMathColA((v) => (v && sch.some((c) => c.name === v) ? v : numFirst));
        setMathColB((v) => (v && sch.some((c) => c.name === v) ? v : numFirst));
        setDateCol((v) => (v && sch.some((c) => c.name === v) ? v : dtFirst));
      }
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to load recipe state" : "Impossible de charger la recette"), "error");
    }
  }, [status?.has_data, status?.dataset_name, status?.recipe_steps, status?.use_cleaned, settings.previewRows, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runOp = async (op: string, params: Record<string, any>, desc = "") => {
    setBusy(true);
    try {
      await api.addStep(op, params, desc);
      await onRefreshStatus();
      await loadAll();
      notify(lang === "en" ? `Applied: ${op}` : `Opération ajoutée : ${op}`, "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Transform failed" : "Échec de la transformation"), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCleaned = async (val: boolean) => {
    try {
      await api.toggleCleaned(val);
      await onRefreshStatus();
      await loadAll();
    } catch (e: any) {
      notify(e.message || t.shared.errors.toggleFailed, "error");
    }
  };

  const handleExportRecipe = async () => {
    try {
      const res = await api.exportRecipe();
      const blob = new Blob([res.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${status?.dataset_name || "dataset"}.recipe.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Export failed" : "Échec de l'export"), "error");
    }
  };

  const handleImportRecipe = async (file: File) => {
    try {
      const text = await file.text();
      await api.importRecipe(text);
      await onRefreshStatus();
      await loadAll();
      notify(lang === "en" ? "Recipe imported and replayed." : "Recette importée et rejouée.", "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Recipe import failed" : "Échec de l'import de la recette"), "error");
    }
  };

  if (!status?.has_data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Wrench className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
          <h2 className="text-base font-semibold">{t.common.noData}</h2>
          <Button className="mt-4" variant="outline" onClick={() => onNavigate("home")}>
            {t.shared.loadDataset}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const allCols = schema.map((c) => c.name);
  const numCols = schema.filter((c) => c.sem_type === "numeric").map((c) => c.name);
  const rowDelta = timeline ? timeline.prepared_rows - timeline.original_rows : 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Top Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.prepare.title}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t.prepare.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border p-0.5" style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}>
            <button
              type="button"
              onClick={() => handleToggleCleaned(true)}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium"
              style={
                status.use_cleaned
                  ? { backgroundColor: "var(--brand-accent)", color: "#ffffff" }
                  : { color: "var(--text-muted)" }
              }
            >
              <Layers className="h-3 w-3" />
              {t.common.cleanedMode}
            </button>
            <button
              type="button"
              onClick={() => handleToggleCleaned(false)}
              className="rounded-md px-2.5 py-1 text-xs font-medium"
              style={
                !status.use_cleaned
                  ? { backgroundColor: "var(--brand-accent)", color: "#ffffff" }
                  : { color: "var(--text-muted)" }
              }
            >
              {t.common.originalMode}
            </button>
          </div>

          <Button size="sm" variant="outline" onClick={handleExportRecipe} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            {t.prepare.exportJson}
          </Button>
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleImportRecipe(e.target.files[0]);
              }}
            />
            <span
              className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium hover:bg-zinc-500/10"
              style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}
            >
              <Upload className="h-3.5 w-3.5" />
              {t.prepare.importJson}
            </span>
          </label>
        </div>
      </div>

      {/* Row Delta Summary */}
      {timeline && (
        <div className="grid grid-cols-3 gap-3">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.prepare.originalRows}</div>
              <div className="font-mono text-lg font-bold">
                {timeline.original_rows.toLocaleString()} × {timeline.original_cols}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.prepare.preparedRows}</div>
              <div className="font-mono text-lg font-bold">
                {timeline.prepared_rows.toLocaleString()} × {timeline.prepared_cols}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{t.prepare.rowDelta}</div>
              <div className={`font-mono text-lg font-bold ${rowDelta < 0 ? "text-amber-500" : "text-emerald-500"}`}>
                {rowDelta > 0 ? `+${rowDelta}` : rowDelta} {t.common.rows}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Split: Transform Studio + Recipe Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{lang === "en" ? "13 Non-Destructive Operations" : "13 Transformations Non-Destructives"}</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="cleaning">
              <TabsList className="mb-3">
                <TabsTrigger value="cleaning">{t.prepare.tabs.cleaning}</TabsTrigger>
                <TabsTrigger value="filters">{t.prepare.tabs.filters}</TabsTrigger>
                <TabsTrigger value="columns">{t.prepare.tabs.columns}</TabsTrigger>
                <TabsTrigger value="outliers">{t.prepare.tabs.outliers}</TabsTrigger>
                <TabsTrigger value="advanced">{t.prepare.tabs.advanced}</TabsTrigger>
              </TabsList>

              {/* Cleaning Tab */}
              <TabsContent value="cleaning" className="space-y-4">
                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.dropNa}</div>
                  <div className="flex gap-2">
                    <Select value={dropNaCol} onChange={(e) => setDropNaCol(e.target.value)} className="flex-1">
                      <option value="(all)">{lang === "en" ? "Any column with missing values" : "Toute colonne avec valeurs manquantes"}</option>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => runOp("drop_na", dropNaCol === "(all)" ? {} : { columns: [dropNaCol] })}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> {t.common.apply}
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.fillNa}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select value={fillNaCol} onChange={(e) => setFillNaCol(e.target.value)}>
                      <option value="(all)">{lang === "en" ? "(all missing columns)" : "(toutes les colonnes incomplètes)"}</option>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Select value={fillStrategy} onChange={(e) => setFillStrategy(e.target.value)}>
                      <option value="median">{lang === "en" ? "Median (numeric)" : "Médiane (numérique)"}</option>
                      <option value="mean">{lang === "en" ? "Mean (numeric)" : "Moyenne (numérique)"}</option>
                      <option value="mode">{lang === "en" ? "Mode (most frequent)" : "Mode (plus fréquent)"}</option>
                      <option value="zero">{lang === "en" ? "Zero (0)" : "Zéro (0)"}</option>
                      <option value="ffill">{lang === "en" ? "Forward Fill" : "Report vers l'avant"}</option>
                      <option value="bfill">{lang === "en" ? "Backward Fill" : "Report vers l'arrière"}</option>
                      <option value="custom">{lang === "en" ? "Custom Value" : "Valeur personnalisée"}</option>
                    </Select>
                    {fillStrategy === "custom" ? (
                      <Input value={fillCustomVal} onChange={(e) => setFillCustomVal(e.target.value)} placeholder={lang === "en" ? "Replacement value" : "Valeur de remplacement"} />
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => runOp("fill_na", { column: fillNaCol, strategy: fillStrategy, value: fillCustomVal })}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> {t.common.apply}
                      </Button>
                    )}
                  </div>
                  {fillStrategy === "custom" && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => runOp("fill_na", { column: fillNaCol, strategy: fillStrategy, value: fillCustomVal })}
                    >
                      {lang === "en" ? "Apply Custom Fill" : "Appliquer la valeur"}
                    </Button>
                  )}
                </div>

                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.dropDuplicates}</div>
                  <div className="flex gap-2">
                    <Select value={dupSubset} onChange={(e) => setDupSubset(e.target.value)} className="flex-1">
                      <option value="(all)">{lang === "en" ? "All columns exact match" : "Correspondance exacte sur toutes les colonnes"}</option>
                      {allCols.map((c) => (
                        <option key={c} value={c}>
                          {lang === "en" ? "Deduplicate by" : "Dédoublonner par"} {c}
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => runOp("drop_duplicates", dupSubset === "(all)" ? {} : { subset: [dupSubset] })}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> {t.common.apply}
                    </Button>
                  </div>
                </div>
              </TabsContent>

              {/* Filter Rows Tab */}
              <TabsContent value="filters" className="space-y-3">
                <div className="rounded-lg border p-4 space-y-3" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.filterRows}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select value={filterCol} onChange={(e) => setFilterCol(e.target.value)}>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Select value={filterOp} onChange={(e) => setFilterOp(e.target.value)}>
                      <option value="eq">{lang === "en" ? "Equals (=)" : "Égal à (=)"}</option>
                      <option value="ne">{lang === "en" ? "Not equals (!=)" : "Différent de (!=)"}</option>
                      <option value="gt">{lang === "en" ? "Greater than (>)" : "Supérieur à (>)"}</option>
                      <option value="ge">{lang === "en" ? "Greater or equal (>=)" : "Supérieur ou égal (>=)"}</option>
                      <option value="lt">{lang === "en" ? "Less than (<)" : "Inférieur à (<)"}</option>
                      <option value="le">{lang === "en" ? "Less or equal (<=)" : "Inférieur ou égal (<=)"}</option>
                      <option value="contains">{lang === "en" ? "Contains text" : "Contient le texte"}</option>
                      <option value="not_contains">{lang === "en" ? "Excludes text" : "Exclut le texte"}</option>
                      <option value="isna">{lang === "en" ? "Is missing" : "Est manquant"}</option>
                      <option value="notna">{lang === "en" ? "Is present" : "Est renseigné"}</option>
                    </Select>
                    {filterOp !== "isna" && filterOp !== "notna" && (
                      <Input value={filterVal} onChange={(e) => setFilterVal(e.target.value)} placeholder={lang === "en" ? "Value..." : "Valeur..."} />
                    )}
                  </div>
                  <Button
                    size="sm"
                    disabled={busy || !filterCol}
                    onClick={() => runOp("filter_rows", { column: filterCol, operator: filterOp, value: filterVal })}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> {lang === "en" ? "Add Row Filter" : "Ajouter le filtre"}
                  </Button>
                </div>
              </TabsContent>

              {/* Columns & Text Tab */}
              <TabsContent value="columns" className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--surface-line)" }}>
                    <div className="text-xs font-semibold">{t.prepare.ops.renameCol}</div>
                    <Select value={renameCol} onChange={(e) => setRenameCol(e.target.value)}>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Input value={renameTo} onChange={(e) => setRenameTo(e.target.value)} placeholder={lang === "en" ? "New column name" : "Nouveau nom de colonne"} />
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={busy || !renameTo.trim()}
                      onClick={() => {
                        runOp("rename_column", { old_name: renameCol, new_name: renameTo.trim() });
                        setRenameTo("");
                      }}
                    >
                      {lang === "en" ? "Rename" : "Renommer"}
                    </Button>
                  </div>

                  <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--surface-line)" }}>
                    <div className="text-xs font-semibold">{t.prepare.ops.dropCol}</div>
                    <Select value={dropCol} onChange={(e) => setDropCol(e.target.value)}>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="w-full"
                      disabled={busy || !dropCol}
                      onClick={() => runOp("drop_columns", { columns: [dropCol] })}
                    >
                      {lang === "en" ? "Drop Selected Column" : "Supprimer la colonne"}
                    </Button>
                  </div>

                  <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--surface-line)" }}>
                    <div className="text-xs font-semibold">{t.prepare.ops.castCol}</div>
                    <Select value={castCol} onChange={(e) => setCastCol(e.target.value)}>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Select value={castTarget} onChange={(e) => setCastTarget(e.target.value)}>
                      <option value="numeric">{t.shared.semTypes.numeric}</option>
                      <option value="string">{lang === "en" ? "string" : "texte"}</option>
                      <option value="datetime">{t.shared.semTypes.datetime}</option>
                      <option value="boolean">{t.shared.semTypes.boolean}</option>
                    </Select>
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={busy || !castCol}
                      onClick={() => runOp("cast_type", { column: castCol, target_type: castTarget })}
                    >
                      {lang === "en" ? "Cast Column" : "Convertir la colonne"}
                    </Button>
                  </div>

                  <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--surface-line)" }}>
                    <div className="text-xs font-semibold">{t.prepare.ops.replaceVal}</div>
                    <Select value={replaceCol} onChange={(e) => setReplaceCol(e.target.value)}>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input value={replaceOld} onChange={(e) => setReplaceOld(e.target.value)} placeholder={lang === "en" ? "Find..." : "Rechercher..."} />
                      <Input value={replaceNew} onChange={(e) => setReplaceNew(e.target.value)} placeholder={lang === "en" ? "Replace with..." : "Remplacer par..."} />
                    </div>
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={busy || !replaceCol || replaceOld === ""}
                      onClick={() => runOp("replace_value", { column: replaceCol, old_value: replaceOld, new_value: replaceNew })}
                    >
                      {lang === "en" ? "Replace Values" : "Remplacer les valeurs"}
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.stripText}</div>
                  <div className="flex flex-wrap gap-2">
                    <Select value={stripCol} onChange={(e) => setStripCol(e.target.value)} className="flex-1">
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Select value={stripCase} onChange={(e) => setStripCase(e.target.value)} className="w-40">
                      <option value="none">{lang === "en" ? "Trim Spaces Only" : "Espaces uniquement"}</option>
                      <option value="lower">{lang === "en" ? "Trim + lowercase" : "Espaces + minuscules"}</option>
                      <option value="upper">{lang === "en" ? "Trim + UPPERCASE" : "Espaces + MAJUSCULES"}</option>
                      <option value="title">{lang === "en" ? "Trim + Title Case" : "Espaces + Majuscule Initiale"}</option>
                    </Select>
                    <Button
                      size="sm"
                      disabled={busy || !stripCol}
                      onClick={() => runOp("strip_whitespace", { column: stripCol, case_mode: stripCase })}
                    >
                      {lang === "en" ? "Normalize Text" : "Normaliser le texte"}
                    </Button>
                  </div>
                </div>
              </TabsContent>

              {/* Outliers & Bins Tab */}
              <TabsContent value="outliers" className="space-y-3">
                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.clipOutliers}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select value={outlierCol} onChange={(e) => setOutlierCol(e.target.value)}>
                      {(numCols.length ? numCols : allCols).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Input type="number" step="0.1" value={outlierFactor} onChange={(e) => setOutlierFactor(e.target.value)} placeholder={lang === "en" ? "IQR Factor (1.5)" : "Facteur IQR (1.5)"} />
                    <Button
                      size="sm"
                      disabled={busy || !outlierCol}
                      onClick={() => runOp("cap_outliers", { column: outlierCol, method: "iqr", factor: Number(outlierFactor) || 1.5 })}
                    >
                      {lang === "en" ? "Cap Outliers" : "Écrêter les extrêmes"}
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.binCol}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <Select value={binCol} onChange={(e) => setBinCol(e.target.value)}>
                      {(numCols.length ? numCols : allCols).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Input type="number" min="2" max="20" value={binCount} onChange={(e) => setBinCount(e.target.value)} placeholder={lang === "en" ? "Bins (5)" : "Intervalles (5)"} />
                    <Input value={binNewCol} onChange={(e) => setBinNewCol(e.target.value)} placeholder={lang === "en" ? "New column (optional)" : "Nouvelle colonne (optionnel)"} />
                    <Button
                      size="sm"
                      disabled={busy || !binCol}
                      onClick={() =>
                        runOp("bin_column", {
                          column: binCol,
                          n_bins: Number(binCount) || 5,
                          new_column: binNewCol.trim() || `${binCol}_binned`,
                        })
                      }
                    >
                      {lang === "en" ? "Create Bins" : "Créer les intervalles"}
                    </Button>
                  </div>
                </div>
              </TabsContent>

              {/* Formulas & Dates Tab */}
              <TabsContent value="advanced" className="space-y-3">
                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.mathOp}</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Select value={mathColA} onChange={(e) => setMathColA(e.target.value)}>
                      {(numCols.length ? numCols : allCols).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Select value={mathOp} onChange={(e) => setMathOp(e.target.value)}>
                      <option value="add">{lang === "en" ? "+ Add" : "+ Ajouter"}</option>
                      <option value="sub">{lang === "en" ? "- Subtract" : "- Soustraire"}</option>
                      <option value="mul">{lang === "en" ? "× Multiply" : "× Multiplier"}</option>
                      <option value="div">{lang === "en" ? "÷ Divide" : "÷ Diviser"}</option>
                    </Select>
                    <Select value={mathColB} onChange={(e) => setMathColB(e.target.value)}>
                      <option value="__const__">{lang === "en" ? "(Constant)" : "(Constante)"}</option>
                      {(numCols.length ? numCols : allCols).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    {mathColB === "__const__" ? (
                      <Input type="number" value={mathConstB} onChange={(e) => setMathConstB(e.target.value)} placeholder={lang === "en" ? "Constant" : "Constante"} />
                    ) : (
                      <Input value={mathNewCol} onChange={(e) => setMathNewCol(e.target.value)} placeholder={lang === "en" ? "New col name" : "Nom de la colonne"} />
                    )}
                  </div>
                  {mathColB === "__const__" && (
                    <Input value={mathNewCol} onChange={(e) => setMathNewCol(e.target.value)} placeholder={lang === "en" ? "New column name" : "Nouveau nom de colonne"} />
                  )}
                  <Button
                    size="sm"
                    disabled={busy || !mathColA}
                    onClick={() =>
                      runOp("derive_column", {
                        col_a: mathColA,
                        operation: mathOp,
                        col_b: mathColB === "__const__" ? null : mathColB,
                        const_b: mathColB === "__const__" ? Number(mathConstB) || 0 : null,
                        new_column: mathNewCol.trim() || `${mathColA}_${mathOp}`,
                      })
                    }
                  >
                    {lang === "en" ? "Create Formula Column" : "Créer la colonne calculée"}
                  </Button>
                </div>

                <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: "var(--surface-line)" }}>
                  <div className="text-xs font-semibold">{t.prepare.ops.datePart}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select value={dateCol} onChange={(e) => setDateCol(e.target.value)}>
                      {allCols.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                    <Select value={datePart} onChange={(e) => setDatePart(e.target.value)}>
                      <option value="year">{lang === "en" ? "Year" : "Année"}</option>
                      <option value="month">{lang === "en" ? "Month" : "Mois"}</option>
                      <option value="day">{lang === "en" ? "Day of Month" : "Jour du mois"}</option>
                      <option value="weekday">{lang === "en" ? "Day of Week" : "Jour de la semaine"}</option>
                      <option value="quarter">{lang === "en" ? "Quarter" : "Trimestre"}</option>
                      <option value="year_month">{lang === "en" ? "Year-Month (YYYY-MM)" : "Année-Mois (AAAA-MM)"}</option>
                    </Select>
                    <Input value={dateNewCol} onChange={(e) => setDateNewCol(e.target.value)} placeholder={lang === "en" ? "New column (optional)" : "Nouvelle colonne (optionnel)"} />
                  </div>
                  <Button
                    size="sm"
                    disabled={busy || !dateCol}
                    onClick={() =>
                      runOp("extract_date_parts", {
                        column: dateCol,
                        parts: [datePart === "weekday" ? "dayofweek" : datePart],
                      })
                    }
                  >
                    {lang === "en" ? "Extract Part" : "Extraire"}
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Right: Replayable Recipe Timeline */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">{t.prepare.pipeline}</CardTitle>
              <CardDescription>
                {timeline?.steps?.length || 0} {lang === "en" ? "steps" : "étapes"}
              </CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={!timeline?.steps?.length}
                onClick={async () => {
                  await api.undoStep();
                  await onRefreshStatus();
                  await loadAll();
                }}
                title={t.prepare.undo}
              >
                <Undo2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!timeline?.steps?.length}
                onClick={async () => {
                  await api.clearRecipe();
                  await onRefreshStatus();
                  await loadAll();
                  notify(lang === "en" ? "Recipe cleared." : "Recette vidée.", "info");
                }}
                className="text-rose-500 hover:text-rose-600"
                title={t.prepare.clearAll}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[420px] overflow-y-auto">
            {!timeline?.steps?.length ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-xs" style={{ borderColor: "var(--surface-line)", color: "var(--text-muted)" }}>
                {t.prepare.emptyRecipe}
              </div>
            ) : (
              timeline.steps.map((step, idx) => (
                <div
                  key={step.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs transition-opacity ${
                    !step.enabled ? "opacity-50" : ""
                  }`}
                  style={{ backgroundColor: "var(--surface-card-2)", borderColor: "var(--surface-line)" }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        #{idx + 1}
                      </Badge>
                      <span className="font-mono font-semibold text-[11px]">{step.op}</span>
                    </div>
                    <div className="mt-1 truncate text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {step.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.moveStep(step.id, -1);
                        await onRefreshStatus();
                        await loadAll();
                      }}
                      disabled={idx === 0}
                      className="rounded p-1 hover:bg-zinc-500/10 disabled:opacity-30"
                      title={lang === "en" ? "Move up" : "Monter"}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.moveStep(step.id, 1);
                        await onRefreshStatus();
                        await loadAll();
                      }}
                      disabled={idx === timeline.steps.length - 1}
                      className="rounded p-1 hover:bg-zinc-500/10 disabled:opacity-30"
                      title={lang === "en" ? "Move down" : "Descendre"}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.toggleStep(step.id, !step.enabled);
                        await onRefreshStatus();
                        await loadAll();
                      }}
                      className="rounded p-1 hover:bg-zinc-500/10"
                      title={
                        step.enabled
                          ? lang === "en" ? "Disable step" : "Désactiver l'étape"
                          : lang === "en" ? "Enable step" : "Activer l'étape"
                      }
                    >
                      <Power className={`h-3.5 w-3.5 ${step.enabled ? "text-emerald-500" : "text-zinc-400"}`} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.removeStep(step.id);
                        await onRefreshStatus();
                        await loadAll();
                      }}
                      className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                      title={lang === "en" ? "Remove step" : "Supprimer l'étape"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Live Output Preview */}
      {preview && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              {status.use_cleaned ? t.common.cleanedMode : t.common.originalMode} — {t.common.preview}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {busy ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--brand-accent)" }} />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {preview.columns.slice(0, 10).map((col) => (
                      <TableHead key={col}>{col}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.slice(0, 10).map((row, idx) => (
                    <TableRow key={idx}>
                      {preview.columns.slice(0, 10).map((col) => (
                        <TableCell key={col} className="max-w-[180px] truncate font-mono text-[11px]">
                          {row[col] === null || row[col] === undefined ? "—" : String(row[col])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
