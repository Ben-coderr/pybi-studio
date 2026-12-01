import React, { useCallback, useEffect, useState } from "react";
import {
  UploadCloud,
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Database,
  Play,
  Layers,
  Table2,
  LayoutGrid,
  Microscope,
  Network,
  ListChecks,
  Loader2,
} from "lucide-react";
import type {
  ColumnInspection,
  DatasetMetadata,
  PageId,
  PreviewResponse,
  ProfilesAndCorrelationResponse,
  SchemaColumn,
  SystemStatus,
} from "@/types/api";
import { api } from "@/lib/api";
import { translations, type Language, semTypeLabel } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";

interface DataPageProps {
  status: SystemStatus | null;
  lang: Language;
  onRefreshStatus: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

const SEM_TYPE_BADGE: Record<string, string> = {
  numeric: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
  categorical: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  datetime: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  boolean: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
  id: "bg-zinc-500/10 text-zinc-500 border-zinc-500/20",
  text: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",
};

export function DataPage({ status, lang, onRefreshStatus, onNavigate }: DataPageProps) {
  const t = translations[lang];
  const { settings, accentHex, notify } = useTheme();

  const [activeTab, setActiveTab] = useState("preview");
  const [metadata, setMetadata] = useState<DatasetMetadata | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [profilesData, setProfilesData] = useState<ProfilesAndCorrelationResponse | null>(null);
  const [inspectedCol, setInspectedCol] = useState<string>("");
  const [inspection, setInspection] = useState<ColumnInspection | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(settings.previewRows || 25);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [loadingInspect, setLoadingInspect] = useState(false);

  // SQLite SQL Console state
  const [sqlQuery, setSqlQuery] = useState("");
  const [sqlResult, setSqlResult] = useState<{ columns: string[]; rows: Record<string, any>[]; total_rows: number } | null>(null);
  const [runningSql, setRunningSql] = useState(false);

  useEffect(() => {
    setPageSize(settings.previewRows || 25);
  }, [settings.previewRows]);

  const fetchCore = useCallback(async () => {
    if (!status?.has_data) return;
    try {
      const [meta, sch] = await Promise.all([api.getMetadata(), api.getSchema()]);
      setMetadata(meta);
      setSchema(sch);
      if (meta.sqlite_table && !sqlQuery) {
        setSqlQuery(`SELECT * FROM "${meta.sqlite_table}" LIMIT 50`);
      }
      if (sch.length > 0 && (!inspectedCol || !sch.some((c) => c.name === inspectedCol))) {
        setInspectedCol(sch[0].name);
      }
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to load metadata" : "Impossible de charger les métadonnées"), "error");
    }
  }, [status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, inspectedCol, sqlQuery, notify]);

  const fetchPreview = useCallback(async () => {
    if (!status?.has_data) return;
    try {
      const prev = await api.getPreview({
        page,
        page_size: pageSize,
        search,
        sort_by: sortBy,
        sort_asc: sortAsc,
      });
      setPreview(prev);
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Preview failed" : "Échec de l'aperçu"), "error");
    }
  }, [status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, page, pageSize, search, sortBy, sortAsc, notify]);

  useEffect(() => {
    fetchCore();
  }, [fetchCore]);

  useEffect(() => {
    const id = setTimeout(() => {
      fetchPreview();
    }, 120);
    return () => clearTimeout(id);
  }, [fetchPreview]);

  useEffect(() => {
    if (!status?.has_data) return;
    if (activeTab === "profiles" || activeTab === "correlation") {
      setLoadingProfiles(true);
      api
        .getProfiles()
        .then(setProfilesData)
        .catch((e) => notify(e.message || (lang === "en" ? "Failed to compute profiles" : "Impossible de calculer les profils"), "error"))
        .finally(() => setLoadingProfiles(false));
    }
  }, [activeTab, status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, notify]);

  useEffect(() => {
    if (!status?.has_data || activeTab !== "inspector" || !inspectedCol) return;
    setLoadingInspect(true);
    api
      .inspectColumn(inspectedCol)
      .then(setInspection)
      .catch((e) => notify(e.message || (lang === "en" ? "Failed to inspect column" : "Impossible d'inspecter la colonne"), "error"))
      .finally(() => setLoadingInspect(false));
  }, [activeTab, inspectedCol, status?.has_data, status?.dataset_name, status?.use_cleaned, status?.recipe_steps, notify]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      await api.uploadDataset(file);
      setPage(1);
      setSortBy(null);
      setSearch("");
      setSqlResult(null);
      await onRefreshStatus();
      notify(lang === "en" ? `Loaded ${file.name}` : `${file.name} chargé`, "success");
    } catch (e: any) {
      notify(e.message || t.shared.errors.uploadFailed, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleSwitchSource = async (payload: { sheet?: string; table?: string }) => {
    try {
      await api.switchSource(payload);
      setPage(1);
      setSortBy(null);
      if (payload.table) {
        setSqlQuery(`SELECT * FROM "${payload.table}" LIMIT 50`);
      }
      await onRefreshStatus();
      notify(lang === "en" ? "Data source switched." : "Source mise à jour.", "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Failed to switch source" : "Impossible de changer de source"), "error");
    }
  };

  const handleRunSql = async (applyAsDataset: boolean) => {
    if (!sqlQuery.trim()) return;
    setRunningSql(true);
    try {
      const res = await api.runSqliteQuery(sqlQuery, applyAsDataset);
      setSqlResult({ columns: res.columns, rows: res.rows, total_rows: res.total_rows });
      if (applyAsDataset) {
        setPage(1);
        await onRefreshStatus();
        notify(lang === "en" ? "SQL result set as active dataset." : "Résultat SQL appliqué comme jeu actif.", "success");
      }
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "SQL query failed" : "Échec de la requête SQL"), "error");
    } finally {
      setRunningSql(false);
    }
  };

  const handleOverrideType = async (column: string, targetType: string) => {
    try {
      await api.overrideType(column, targetType);
      await onRefreshStatus();
      await fetchCore();
      notify(`${column} → ${semTypeLabel(t, targetType)}`, "success");
    } catch (e: any) {
      notify(e.message || (lang === "en" ? "Type override failed" : "Échec du changement de type"), "error");
    }
  };

  const handleResetTypes = async () => {
    try {
      await api.resetTypes();
      await onRefreshStatus();
      await fetchCore();
      notify(lang === "en" ? "Types reset to auto-detected." : "Types réinitialisés.", "info");
    } catch (e: any) {
      notify(e.message || t.shared.errors.resetFailed, "error");
    }
  };

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(col);
      setSortAsc(true);
    }
    setPage(1);
  };

  const handleToggleCleaned = async (val: boolean) => {
    try {
      await api.toggleCleaned(val);
      setPage(1);
      await onRefreshStatus();
    } catch (e: any) {
      notify(e.message || t.shared.errors.toggleFailed, "error");
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Top Ingestion & Export Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.data.title}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t.data.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer">
            <input
              type="file"
              className="hidden"
              accept=".csv,.tsv,.txt,.xlsx,.xls,.json,.parquet,.db,.sqlite,.sqlite3"
              onChange={(e) => {
                if (e.target.files?.[0]) handleUpload(e.target.files[0]);
              }}
            />
            <span
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium shadow-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5" />}
              {lang === "en" ? "Upload File" : "Importer"}
            </span>
          </label>

          {status?.has_data && (
            <div className="flex items-center gap-1 rounded-md border px-1.5 py-1" style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card)" }}>
              <Download className="h-3.5 w-3.5 mx-1" style={{ color: "var(--text-muted)" }} />
              {["csv", "json", "xlsx", "parquet", "sqlite"].map((fmt) => (
                <a
                  key={fmt}
                  href={api.getExportUrl(fmt)}
                  className="rounded px-2 py-0.5 text-[11px] font-mono font-semibold uppercase hover:bg-zinc-500/10"
                >
                  {fmt}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {!status?.has_data ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Database className="h-10 w-10 mb-3" style={{ color: "var(--brand-accent)" }} />
            <h2 className="text-base font-semibold">{t.common.noData}</h2>
            <p className="mt-1 max-w-md text-xs" style={{ color: "var(--text-muted)" }}>
              {t.common.loadPrompt}
            </p>
            <Button className="mt-4" variant="outline" onClick={() => onNavigate("home")}>
              {lang === "en" ? "Go to Samples & Upload" : "Aller aux Échantillons"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Source Metadata & Multi-Sheet / SQLite Switcher Bar */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline" className="font-mono uppercase">
                  {metadata?.format || "CSV"}
                </Badge>
                {metadata?.encoding && (
                  <span style={{ color: "var(--text-muted)" }}>
                    {lang === "en" ? "Encoding:" : "Encodage :"} <strong className="text-[var(--text-main)]">{metadata.encoding}</strong>
                  </span>
                )}
                {metadata?.separator && (
                  <span style={{ color: "var(--text-muted)" }}>
                    {lang === "en" ? "Sep:" : "Sép. :"} <strong className="font-mono text-[var(--text-main)]">{metadata.separator === "\t" ? "\\t" : metadata.separator}</strong>
                  </span>
                )}
                {metadata?.sheets && metadata.sheets.length > 1 && (
                  <div className="flex items-center gap-1.5 ml-2">
                    <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                      {lang === "en" ? "Sheet:" : "Feuille :"}
                    </span>
                    <Select
                      value={metadata.sheet || metadata.sheets[0]}
                      onChange={(e) => handleSwitchSource({ sheet: e.target.value })}
                      className="h-7 w-40 text-xs"
                    >
                      {metadata.sheets.map((sh) => (
                        <option key={sh} value={sh}>
                          {sh}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
                {metadata?.tables && metadata.tables.length > 0 && (
                  <div className="flex items-center gap-1.5 ml-2">
                    <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                      {lang === "en" ? "SQLite Table:" : "Table SQLite :"}
                    </span>
                    <Select
                      value={metadata.sqlite_table || metadata.tables[0]}
                      onChange={(e) => handleSwitchSource({ table: e.target.value })}
                      className="h-7 w-44 text-xs"
                    >
                      {metadata.tables.map((tb) => (
                        <option key={tb} value={tb}>
                          {tb}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>

              {status.recipe_steps > 0 && (
                <div className="flex items-center gap-1 rounded-lg border p-0.5" style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card-2)" }}>
                  <button
                    type="button"
                    onClick={() => handleToggleCleaned(true)}
                    className="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                    style={
                      status.use_cleaned
                        ? { backgroundColor: "var(--brand-accent)", color: "#ffffff" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    {t.common.cleanedMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleCleaned(false)}
                    className="rounded-md px-2.5 py-1 text-xs font-medium transition-all"
                    style={
                      !status.use_cleaned
                        ? { backgroundColor: "var(--brand-accent)", color: "#ffffff" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    {t.common.originalMode}
                  </button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Optional Read-Only SQLite Query Bar when SQLite loaded */}
          {metadata?.tables && metadata.tables.length > 0 && (
            <Card>
              <CardHeader className="py-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Database className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
                  {lang === "en" ? "Read-Only SQLite Query Console" : "Console SQLite Lecture Seule"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={sqlQuery}
                    onChange={(e) => setSqlQuery(e.target.value)}
                    placeholder={lang === "en" ? "SELECT * FROM table LIMIT 100" : "SELECT * FROM ma_table LIMIT 100"}
                    className="font-mono text-xs"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleRunSql(false)} disabled={runningSql} className="gap-1.5">
                      <Play className="h-3.5 w-3.5" />
                      {lang === "en" ? "Preview SQL" : "Tester"}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleRunSql(true)}
                      disabled={runningSql}
                      className="gap-1.5"
                      style={{ backgroundColor: "var(--brand-accent)", color: "#ffffff" }}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      {lang === "en" ? "Apply as Dataset" : "Appliquer"}
                    </Button>
                  </div>
                </div>
                {sqlResult && (
                  <div className="space-y-1.5">
                    <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {lang === "en"
                        ? `Query returned ${sqlResult.total_rows} rows (showing top ${sqlResult.rows.length}).`
                        : `La requête a renvoyé ${sqlResult.total_rows} lignes (${sqlResult.rows.length} premières affichées).`}
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {sqlResult.columns.map((c) => (
                            <TableHead key={c}>{c}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sqlResult.rows.slice(0, 10).map((row, idx) => (
                          <TableRow key={idx}>
                            {sqlResult.columns.map((c) => (
                              <TableCell key={c} className="font-mono text-[11px]">
                                {row[c] === null || row[c] === undefined ? "—" : String(row[c])}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Explorer Sub-Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="preview" className="gap-1.5">
                <Table2 className="h-3.5 w-3.5" />
                {lang === "en" ? "Data Preview" : "Aperçu Tableau"}
              </TabsTrigger>
              <TabsTrigger value="profiles" className="gap-1.5">
                <LayoutGrid className="h-3.5 w-3.5" />
                {lang === "en" ? "Column Profiles" : "Profils Colonnes"}
              </TabsTrigger>
              <TabsTrigger value="inspector" className="gap-1.5">
                <Microscope className="h-3.5 w-3.5" />
                {lang === "en" ? "Column Inspector" : "Inspecteur Colonne"}
              </TabsTrigger>
              <TabsTrigger value="correlation" className="gap-1.5">
                <Network className="h-3.5 w-3.5" />
                {lang === "en" ? "Correlation Matrix" : "Corrélations"}
              </TabsTrigger>
              <TabsTrigger value="schema" className="gap-1.5">
                <ListChecks className="h-3.5 w-3.5" />
                {lang === "en" ? "Semantic Schema" : "Schéma Sémantique"}
              </TabsTrigger>
            </TabsList>

            {/* 1. Interactive Preview */}
            <TabsContent value="preview">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-base">{t.data.previewTitle}</CardTitle>
                      <CardDescription>
                        {preview
                          ? `${preview.filtered_rows.toLocaleString()} / ${preview.total_rows.toLocaleString()} ${t.common.rows} · ${preview.total_cols} ${t.common.cols}`
                          : t.data.showingFirst}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-56">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                        <Input
                          value={search}
                          onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                          }}
                          placeholder={t.common.search}
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                      <Select
                        value={String(pageSize)}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setPage(1);
                        }}
                        className="h-8 w-24 text-xs"
                      >
                        {[10, 25, 50, 100].map((n) => (
                          <option key={n} value={n}>
                            {n} {t.common.rows}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {preview && (
                    <>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {preview.columns.map((col) => (
                              <TableHead key={col}>
                                <button
                                  type="button"
                                  onClick={() => handleSort(col)}
                                  className="inline-flex items-center gap-1 font-semibold hover:underline"
                                >
                                  <span>{col}</span>
                                  <ArrowUpDown
                                    className="h-3 w-3 opacity-60"
                                    style={sortBy === col ? { color: "var(--brand-accent)", opacity: 1 } : undefined}
                                  />
                                </button>
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {preview.rows.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={preview.columns.length} className="py-8 text-center" style={{ color: "var(--text-muted)" }}>
                                {lang === "en" ? "No matching rows." : "Aucune ligne correspondante."}
                              </TableCell>
                            </TableRow>
                          ) : (
                            preview.rows.map((row, idx) => (
                              <TableRow key={idx}>
                                {preview.columns.map((col) => (
                                  <TableCell key={col} className="max-w-[220px] truncate font-mono text-[11px]">
                                    {row[col] === null || row[col] === undefined ? (
                                      <span className="italic opacity-45">null</span>
                                    ) : (
                                      String(row[col])
                                    )}
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>

                      <div className="flex items-center justify-between text-xs" style={{ color: "var(--text-muted)" }}>
                        <span>
                          Page {preview.page} / {preview.total_pages}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="h-7 px-2"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={page >= preview.total_pages}
                            onClick={() => setPage((p) => Math.min(preview.total_pages, p + 1))}
                            className="h-7 px-2"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* 2. Column Profiles Grid */}
            <TabsContent value="profiles">
              {loadingProfiles ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand-accent)" }} />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {(profilesData?.profiles || []).map((prof) => (
                    <Card key={prof.name} className="flex flex-col justify-between hover:shadow-md transition-shadow">
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="truncate text-sm font-semibold">{prof.name}</CardTitle>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SEM_TYPE_BADGE[prof.sem_type] || ""}`}>
                            {semTypeLabel(t, prof.sem_type)}
                          </span>
                        </div>
                        <CardDescription>
                          {prof.unique.toLocaleString()} {lang === "en" ? "unique" : "uniques"} · {prof.missing.toLocaleString()}{" "}
                          {lang === "en" ? "missing" : "manquantes"} ({prof.pct_missing.toFixed(1)}%)
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {Object.keys(prof.stats || {}).length > 0 && (
                          <div className="grid grid-cols-2 gap-1.5 rounded-lg p-2 text-[11px]" style={{ backgroundColor: "var(--surface-card-2)" }}>
                            {Object.entries(prof.stats).slice(0, 6).map(([k, v]) => (
                              <div key={k} className="flex justify-between gap-1">
                                <span style={{ color: "var(--text-muted)" }}>{k}:</span>
                                <span className="font-mono font-semibold truncate">{String(v)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {prof.top_values && prof.top_values.length > 0 && (
                          <div className="space-y-1">
                            {prof.top_values.slice(0, 3).map((tv) => (
                              <div key={tv.value} className="space-y-0.5 text-[11px]">
                                <div className="flex justify-between">
                                  <span className="truncate max-w-[160px]">{tv.value}</span>
                                  <span className="font-mono" style={{ color: "var(--text-muted)" }}>
                                    {tv.pct.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-500/15">
                                  <div
                                    className="h-full rounded-full"
                                    style={{ width: `${Math.min(100, tv.pct)}%`, backgroundColor: "var(--brand-accent)" }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full h-7 text-xs"
                          onClick={() => {
                            setInspectedCol(prof.name);
                            setActiveTab("inspector");
                          }}
                        >
                          {lang === "en" ? "Inspect Distribution" : "Inspecter Distribution"}
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* 3. Column Inspector */}
            <TabsContent value="inspector">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <Card className="lg:col-span-4">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">{lang === "en" ? "Select Column" : "Choisir Colonne"}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Select value={inspectedCol} onChange={(e) => setInspectedCol(e.target.value)}>
                      {schema.map((col) => (
                        <option key={col.name} value={col.name}>
                          {col.name} ({semTypeLabel(t, col.sem_type)})
                        </option>
                      ))}
                    </Select>

                    {inspection && (
                      <div className="space-y-2 pt-2 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-lg p-2.5" style={{ backgroundColor: "var(--surface-card-2)" }}>
                            <div style={{ color: "var(--text-muted)" }}>{lang === "en" ? "Valid Rows" : "Lignes valides"}</div>
                            <div className="font-mono text-sm font-bold">{inspection.count.toLocaleString()}</div>
                          </div>
                          <div className="rounded-lg p-2.5" style={{ backgroundColor: "var(--surface-card-2)" }}>
                            <div style={{ color: "var(--text-muted)" }}>{t.data.missingValues}</div>
                            <div className="font-mono text-sm font-bold">
                              {inspection.missing} ({inspection.pct_missing.toFixed(1)}%)
                            </div>
                          </div>
                          <div className="rounded-lg p-2.5" style={{ backgroundColor: "var(--surface-card-2)" }}>
                            <div style={{ color: "var(--text-muted)" }}>{t.data.uniqueValues}</div>
                            <div className="font-mono text-sm font-bold">{inspection.unique.toLocaleString()}</div>
                          </div>
                          <div className="rounded-lg p-2.5" style={{ backgroundColor: "var(--surface-card-2)" }}>
                            <div style={{ color: "var(--text-muted)" }}>{lang === "en" ? "Dtype" : "Type pandas"}</div>
                            <div className="font-mono text-xs font-bold truncate">{inspection.dtype}</div>
                          </div>
                        </div>

                        {Object.keys(inspection.stats || {}).length > 0 && (
                          <div className="rounded-lg border p-3 space-y-1.5" style={{ borderColor: "var(--surface-line)" }}>
                            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                              {lang === "en" ? "Summary Statistics" : "Statistiques descriptives"}
                            </div>
                            {Object.entries(inspection.stats).map(([k, v]) => (
                              <div key={k} className="flex justify-between">
                                <span style={{ color: "var(--text-muted)" }}>{k}</span>
                                <span className="font-mono font-semibold">{String(v)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="lg:col-span-8">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      {inspectedCol} — Distribution ({inspection?.distribution?.kind || (lang === "en" ? "chart" : "graphique")})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingInspect ? (
                      <div className="flex h-[320px] items-center justify-center">
                        <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand-accent)" }} />
                      </div>
                    ) : inspection?.distribution?.labels?.length ? (
                      <PlotlyChart
                        height={340}
                        data={[
                          {
                            type: "bar",
                            x: inspection.distribution.labels,
                            y: inspection.distribution.counts,
                            marker: { color: accentHex },
                          },
                        ]}
                        layout={{
                          xaxis: { title: inspectedCol },
                          yaxis: { title: lang === "en" ? "Frequency" : "Fréquence" },
                        }}
                      />
                    ) : (
                      <div className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                        {lang === "en"
                          ? "No distribution data available for this column."
                          : "Aucune donnée de distribution pour cette colonne."}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* 4. Correlation Matrix */}
            <TabsContent value="correlation">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <Card className="lg:col-span-8">
                  <CardHeader>
                    <CardTitle className="text-base">{lang === "en" ? "Pearson Correlation Heatmap" : "Matrice de Corrélation"}</CardTitle>
                    <CardDescription>
                      {lang === "en"
                        ? "Linear correlation coefficients (-1 to +1) across numeric features."
                        : "Coefficients de corrélation linéaire (-1 à +1) entre variables numériques."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {profilesData?.correlation?.columns?.length ? (
                      <PlotlyChart
                        height={420}
                        data={[
                          {
                            type: "heatmap",
                            z: profilesData.correlation.matrix,
                            x: profilesData.correlation.columns,
                            y: profilesData.correlation.columns,
                            colorscale: "RdBu",
                            zmin: -1,
                            zmax: 1,
                            texttemplate: "%{z:.2f}",
                            hoverongaps: false,
                          },
                        ]}
                        layout={{
                          margin: { t: 24, r: 24, b: 84, l: 96 },
                        }}
                      />
                    ) : (
                      <div className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                        {lang === "en"
                          ? "At least 2 numeric columns are required to compute a correlation matrix."
                          : "Au moins 2 colonnes numériques sont requises."}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="lg:col-span-4">
                  <CardHeader>
                    <CardTitle className="text-base">{lang === "en" ? "Strongest Pairs" : "Paires Fortes"}</CardTitle>
                    <CardDescription>|r| ≥ 0.40</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {profilesData?.correlation?.strong_pairs?.length ? (
                      profilesData.correlation.strong_pairs.map((p, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                          style={{ borderColor: "var(--surface-line)", backgroundColor: "var(--surface-card-2)" }}
                        >
                          <div className="truncate pr-2">
                            <span className="font-semibold">{p.col1}</span> × <span className="font-semibold">{p.col2}</span>
                          </div>
                          <Badge variant={Math.abs(p.r) >= 0.7 ? "success" : "secondary"} className="font-mono">
                            {p.r > 0 ? `+${p.r.toFixed(2)}` : p.r.toFixed(2)}
                          </Badge>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {lang === "en" ? "No strong correlations (|r| ≥ 0.40) found." : "Aucune corrélation forte (|r| ≥ 0.40)."}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* 5. Semantic Schema */}
            <TabsContent value="schema">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div>
                    <CardTitle className="text-base">{t.data.schemaTitle}</CardTitle>
                    <CardDescription>
                      {lang === "en"
                        ? "Override any column's semantic role to adjust charts, quality checks, and ML encoding."
                        : "Ajustez manuellement les types sémantiques pour adapter graphiques et modèles ML."}
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="outline" onClick={handleResetTypes} className="gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    {lang === "en" ? "Auto-Detect All" : "Auto-Détecter"}
                  </Button>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t.data.colName}</TableHead>
                        <TableHead>{t.data.semType}</TableHead>
                        <TableHead>{t.data.uniqueValues}</TableHead>
                        <TableHead>{t.data.missingValues}</TableHead>
                        <TableHead>{t.data.examples}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {schema.map((col) => (
                        <TableRow key={col.name}>
                          <TableCell className="font-semibold">{col.name}</TableCell>
                          <TableCell>
                            <Select
                              value={col.sem_type}
                              onChange={(e) => handleOverrideType(col.name, e.target.value)}
                              className="h-7 w-36 text-xs"
                            >
                              {["numeric", "categorical", "datetime", "boolean", "id", "text"].map((st) => (
                                <option key={st} value={st}>
                                  {semTypeLabel(t, st)}
                                </option>
                              ))}
                            </Select>
                          </TableCell>
                          <TableCell className="font-mono">{col.n_unique.toLocaleString()}</TableCell>
                          <TableCell className="font-mono">
                            {col.n_missing} ({col.pct_missing.toFixed(1)}%)
                          </TableCell>
                          <TableCell className="max-w-[260px] truncate font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                            {(col.sample_values || []).join(", ")}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
