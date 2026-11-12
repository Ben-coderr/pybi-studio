import React, { useEffect, useState } from "react";
import {
  SlidersHorizontal,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Download,
  Upload,
  CheckCircle2,
  Sliders,
  Filter,
  Layers,
  Percent,
  Sparkles,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { api, RecipeTimeline, SchemaColumn } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";

interface PreparePageProps {
  lang: Language;
  onRecipeChanged: () => void;
}

export function PreparePage({ lang, onRecipeChanged }: PreparePageProps) {
  const t = translations[lang];

  const [loading, setLoading] = useState(false);
  const [timeline, setTimeline] = useState<RecipeTimeline | null>(null);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [preview, setPreview] = useState<{ rows: Record<string, any>[]; columns: string[] }>({
    rows: [],
    columns: [],
  });

  // Form states for adding operations
  // Missing / Duplicates
  const [dropNaCol, setDropNaCol] = useState("");
  const [fillNaCol, setFillNaCol] = useState("");
  const [fillNaStrategy, setFillNaStrategy] = useState("mean");
  const [fillNaVal, setFillNaVal] = useState("");

  // Filter Rows
  const [filterCol, setFilterCol] = useState("");
  const [filterOp, setFilterOp] = useState("==");
  const [filterVal, setFilterVal] = useState("");

  // Columns & Types
  const [renameOldCol, setRenameOldCol] = useState("");
  const [renameNewCol, setRenameNewCol] = useState("");
  const [dropTargetCol, setDropTargetCol] = useState("");
  const [castCol, setCastCol] = useState("");
  const [castTargetType, setCastTargetType] = useState("string");

  // Outliers & Bins
  const [clipCol, setClipCol] = useState("");
  const [clipFactor, setClipFactor] = useState("1.5");
  const [binCol, setBinCol] = useState("");
  const [binCount, setBinCount] = useState("4");

  // Advanced / Math / Dates
  const [mathColA, setMathColA] = useState("");
  const [mathColB, setMathColB] = useState("");
  const [mathOp, setMathOp] = useState("+");
  const [mathNewCol, setMathNewCol] = useState("");
  const [dateCol, setDateCol] = useState("");
  const [datePart, setDatePart] = useState("year");

  const loadAll = async () => {
    try {
      setLoading(true);
      const [tData, sData, pData] = await Promise.all([
        api.getRecipe(),
        api.getSchema().catch(() => []),
        api.getPreview(10).catch(() => ({ rows: [], columns: [] })),
      ]);
      setTimeline(tData);
      setSchema(sData);
      setPreview(pData);
      if (sData.length > 0) {
        if (!dropNaCol) setDropNaCol(sData[0].name);
        if (!fillNaCol) setFillNaCol(sData[0].name);
        if (!filterCol) setFilterCol(sData[0].name);
        if (!renameOldCol) setRenameOldCol(sData[0].name);
        if (!dropTargetCol) setDropTargetCol(sData[0].name);
        if (!castCol) setCastCol(sData[0].name);
        if (!clipCol) setClipCol(sData[0].name);
        if (!binCol) setBinCol(sData[0].name);
        if (!mathColA) setMathColA(sData[0].name);
        if (!mathColB) setMathColB(sData[0].name);
        if (!dateCol) setDateCol(sData[0].name);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddStep = async (op: string, params: Record<string, any>, desc: string) => {
    try {
      await api.addStep(op, params, desc);
      onRecipeChanged();
      await loadAll();
    } catch (err: any) {
      alert(`Error applying transformation: ${err.message}`);
    }
  };

  const handleToggleStep = async (stepId: string, enabled: boolean) => {
    try {
      await api.toggleStep(stepId, enabled);
      onRecipeChanged();
      await loadAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleMoveStep = async (stepId: string, dir: number) => {
    try {
      await api.moveStep(stepId, dir);
      onRecipeChanged();
      await loadAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRemoveStep = async (stepId: string) => {
    try {
      await api.removeStep(stepId);
      onRecipeChanged();
      await loadAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleUndo = async () => {
    try {
      await api.undoStep();
      onRecipeChanged();
      await loadAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleClear = async () => {
    if (!confirm("Are you sure you want to clear all recipe steps?")) return;
    try {
      await api.clearRecipe();
      onRecipeChanged();
      await loadAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const delta =
    timeline && timeline.original_rows > 0
      ? timeline.prepared_rows - timeline.original_rows
      : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t.prepare.title}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t.prepare.subtitle}
          </p>
        </div>

        {/* Stats & Actions */}
        {timeline && (
          <div className="flex items-center space-x-2">
            <Badge variant="outline" className="text-xs py-1 px-3">
              {timeline.original_rows.toLocaleString()} → {timeline.prepared_rows.toLocaleString()}{" "}
              rows (
              <span className={delta < 0 ? "text-rose-500" : delta > 0 ? "text-emerald-500" : ""}>
                {delta >= 0 ? `+${delta}` : delta}
              </span>
              )
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={handleUndo}
              disabled={timeline.steps.length === 0}
              className="h-8 text-xs"
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" />
              Undo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClear}
              disabled={timeline.steps.length === 0}
              className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Recipe Timeline View */}
      <Card className="shadow-xs">
        <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Sliders className="h-4 w-4 text-zinc-600 dark:text-zinc-300" />
              <CardTitle className="text-sm font-semibold">{t.prepare.pipeline}</CardTitle>
            </div>
            <span className="text-xs text-zinc-400 font-mono">
              {timeline?.steps.length || 0} operations in sequence
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {timeline && timeline.steps.length > 0 ? (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {timeline.steps.map((step, idx) => (
                <div
                  key={step.id}
                  className={`flex items-center justify-between p-3.5 transition-colors ${
                    step.enabled
                      ? "bg-white hover:bg-zinc-50/60 dark:bg-zinc-950 dark:hover:bg-zinc-900/40"
                      : "bg-zinc-50/70 dark:bg-zinc-900/40 opacity-60"
                  }`}
                >
                  <div className="flex items-center space-x-3.5">
                    <input
                      type="checkbox"
                      checked={step.enabled}
                      onChange={(e) => handleToggleStep(step.id, e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-950 cursor-pointer"
                      title={step.enabled ? "Disable step" : "Enable step"}
                    />
                    <span className="font-mono text-xs text-zinc-400 w-5">
                      #{idx + 1}
                    </span>
                    <Badge
                      variant="outline"
                      className="font-mono text-[10px] uppercase bg-zinc-50 dark:bg-zinc-900 px-2 py-0.5"
                    >
                      {step.op}
                    </Badge>
                    <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {step.description || JSON.stringify(step.params)}
                    </span>
                  </div>

                  <div className="flex items-center space-x-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                      disabled={idx === 0}
                      onClick={() => handleMoveStep(step.id, -1)}
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                      disabled={idx === timeline.steps.length - 1}
                      onClick={() => handleMoveStep(step.id, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      onClick={() => handleRemoveStep(step.id)}
                      title="Delete step"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-zinc-400">
              {t.prepare.emptyRecipe}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Operation Tabs Builder */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Add Transformation</CardTitle>
          <CardDescription className="text-xs">
            Select a transformation category to append a new auditable step to your pipeline.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="cleaning">
            <TabsList className="grid w-full grid-cols-5 text-xs">
              <TabsTrigger value="cleaning">{t.prepare.tabs.cleaning}</TabsTrigger>
              <TabsTrigger value="filters">{t.prepare.tabs.filters}</TabsTrigger>
              <TabsTrigger value="columns">{t.prepare.tabs.columns}</TabsTrigger>
              <TabsTrigger value="outliers">{t.prepare.tabs.outliers}</TabsTrigger>
              <TabsTrigger value="advanced">{t.prepare.tabs.advanced}</TabsTrigger>
            </TabsList>

            {/* TAB 1: Cleaning (Missing / Duplicates) */}
            <TabsContent value="cleaning" className="space-y-4 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Drop NA */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.dropNa}</h4>
                  <Select
                    value={dropNaCol}
                    onChange={(e) => setDropNaCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    <option value="">All Columns</option>
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    onClick={() =>
                      handleAddStep(
                        "drop_na",
                        dropNaCol ? { subset: [dropNaCol] } : {},
                        dropNaCol ? `Drop missing in ${dropNaCol}` : "Drop rows with missing values"
                      )
                    }
                  >
                    Apply Drop NA
                  </Button>
                </div>

                {/* Fill NA */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.fillNa}</h4>
                  <Select
                    value={fillNaCol}
                    onChange={(e) => setFillNaCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      value={fillNaStrategy}
                      onChange={(e) => setFillNaStrategy(e.target.value)}
                      className="h-8 text-xs"
                    >
                      <option value="mean">Mean</option>
                      <option value="median">Median</option>
                      <option value="mode">Mode</option>
                      <option value="constant">Constant</option>
                    </Select>
                    {fillNaStrategy === "constant" && (
                      <Input
                        placeholder="Value"
                        value={fillNaVal}
                        onChange={(e) => setFillNaVal(e.target.value)}
                        className="h-8 text-xs"
                      />
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!fillNaCol}
                    onClick={() =>
                      handleAddStep(
                        "fill_na",
                        {
                          column: fillNaCol,
                          strategy: fillNaStrategy,
                          value: fillNaStrategy === "constant" ? fillNaVal : undefined,
                        },
                        `Impute ${fillNaCol} with ${fillNaStrategy}`
                      )
                    }
                  >
                    Apply Fill NA
                  </Button>
                </div>

                {/* Drop Duplicates */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2 flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-semibold">{t.prepare.ops.dropDuplicates}</h4>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Removes redundant identical rows across all attributes.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="default"
                    className="w-full text-xs h-7"
                    onClick={() =>
                      handleAddStep("drop_duplicates", {}, "Remove duplicate rows")
                    }
                  >
                    Drop Duplicates
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: Filter Rows */}
            <TabsContent value="filters" className="space-y-4 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Column</label>
                  <Select
                    value={filterCol}
                    onChange={(e) => setFilterCol(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Operator</label>
                  <Select
                    value={filterOp}
                    onChange={(e) => setFilterOp(e.target.value)}
                    className="h-8 text-xs mt-1"
                  >
                    <option value="==">== (Equals)</option>
                    <option value="!=">!= (Not Equals)</option>
                    <option value=">">&gt; (Greater)</option>
                    <option value=">=">&gt;= (Greater or Equal)</option>
                    <option value="<">&lt; (Less)</option>
                    <option value="<=">&lt;= (Less or Equal)</option>
                    <option value="contains">contains (Text)</option>
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Value</label>
                  <Input
                    placeholder="Filter value..."
                    value={filterVal}
                    onChange={(e) => setFilterVal(e.target.value)}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <Button
                  size="sm"
                  className="h-8 text-xs"
                  disabled={!filterCol || !filterVal}
                  onClick={() =>
                    handleAddStep(
                      "filter_rows",
                      {
                        column: filterCol,
                        operator: filterOp,
                        value: isNaN(Number(filterVal)) ? filterVal : Number(filterVal),
                      },
                      `Filter ${filterCol} ${filterOp} ${filterVal}`
                    )
                  }
                >
                  Add Filter Step
                </Button>
              </div>
            </TabsContent>

            {/* TAB 3: Columns & Types */}
            <TabsContent value="columns" className="space-y-4 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Rename Column */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.renameCol}</h4>
                  <Select
                    value={renameOldCol}
                    onChange={(e) => setRenameOldCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    placeholder="New column name..."
                    value={renameNewCol}
                    onChange={(e) => setRenameNewCol(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!renameOldCol || !renameNewCol}
                    onClick={() =>
                      handleAddStep(
                        "rename_column",
                        { old_name: renameOldCol, new_name: renameNewCol },
                        `Rename ${renameOldCol} to ${renameNewCol}`
                      )
                    }
                  >
                    Rename
                  </Button>
                </div>

                {/* Drop Column */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.dropCol}</h4>
                  <Select
                    value={dropTargetCol}
                    onChange={(e) => setDropTargetCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="w-full text-xs h-7"
                    disabled={!dropTargetCol}
                    onClick={() =>
                      handleAddStep(
                        "drop_column",
                        { columns: [dropTargetCol] },
                        `Drop column ${dropTargetCol}`
                      )
                    }
                  >
                    Drop Column
                  </Button>
                </div>

                {/* Cast Column */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.castCol}</h4>
                  <Select
                    value={castCol}
                    onChange={(e) => setCastCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={castTargetType}
                    onChange={(e) => setCastTargetType(e.target.value)}
                    className="h-8 text-xs"
                  >
                    <option value="string">string</option>
                    <option value="int">integer</option>
                    <option value="float">float</option>
                    <option value="datetime">datetime</option>
                    <option value="boolean">boolean</option>
                  </Select>
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!castCol}
                    onClick={() =>
                      handleAddStep(
                        "cast_column",
                        { column: castCol, target_type: castTargetType },
                        `Cast ${castCol} to ${castTargetType}`
                      )
                    }
                  >
                    Cast Type
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* TAB 4: Outliers & Bins */}
            <TabsContent value="outliers" className="space-y-4 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Clip Outliers */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.clipOutliers}</h4>
                  <Select
                    value={clipCol}
                    onChange={(e) => setClipCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema
                      .filter((c) => c.sem_type === "numeric")
                      .map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </Select>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-zinc-500">IQR Factor:</span>
                    <Input
                      type="number"
                      value={clipFactor}
                      onChange={(e) => setClipFactor(e.target.value)}
                      className="h-8 text-xs w-24"
                    />
                  </div>
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!clipCol}
                    onClick={() =>
                      handleAddStep(
                        "clip_outliers",
                        { column: clipCol, factor: parseFloat(clipFactor) || 1.5 },
                        `Clip outliers on ${clipCol} (IQR factor ${clipFactor})`
                      )
                    }
                  >
                    Clip Outliers
                  </Button>
                </div>

                {/* Bin Column */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.binCol}</h4>
                  <Select
                    value={binCol}
                    onChange={(e) => setBinCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema
                      .filter((c) => c.sem_type === "numeric")
                      .map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                  </Select>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-zinc-500">Bin Buckets:</span>
                    <Input
                      type="number"
                      value={binCount}
                      onChange={(e) => setBinCount(e.target.value)}
                      className="h-8 text-xs w-24"
                    />
                  </div>
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!binCol}
                    onClick={() =>
                      handleAddStep(
                        "bin_column",
                        { column: binCol, bins: parseInt(binCount, 10) || 4 },
                        `Bin ${binCol} into ${binCount} quantile intervals`
                      )
                    }
                  >
                    Bin Column
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* TAB 5: Advanced (Math & Dates) */}
            <TabsContent value="advanced" className="space-y-4 pt-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Math Op */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.mathOp}</h4>
                  <div className="grid grid-cols-3 gap-2">
                    <Select
                      value={mathColA}
                      onChange={(e) => setMathColA(e.target.value)}
                      className="h-8 text-xs"
                    >
                      {schema
                        .filter((c) => c.sem_type === "numeric")
                        .map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                    </Select>
                    <Select
                      value={mathOp}
                      onChange={(e) => setMathOp(e.target.value)}
                      className="h-8 text-xs"
                    >
                      <option value="+">+</option>
                      <option value="-">-</option>
                      <option value="*">*</option>
                      <option value="/">/</option>
                    </Select>
                    <Select
                      value={mathColB}
                      onChange={(e) => setMathColB(e.target.value)}
                      className="h-8 text-xs"
                    >
                      {schema
                        .filter((c) => c.sem_type === "numeric")
                        .map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <Input
                    placeholder="New output column name..."
                    value={mathNewCol}
                    onChange={(e) => setMathNewCol(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!mathColA || !mathColB || !mathNewCol}
                    onClick={() =>
                      handleAddStep(
                        "math_op",
                        { col_a: mathColA, col_b: mathColB, op: mathOp, new_col: mathNewCol },
                        `${mathNewCol} = ${mathColA} ${mathOp} ${mathColB}`
                      )
                    }
                  >
                    Compute New Column
                  </Button>
                </div>

                {/* Extract Date Part */}
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <h4 className="text-xs font-semibold">{t.prepare.ops.datePart}</h4>
                  <Select
                    value={dateCol}
                    onChange={(e) => setDateCol(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {schema.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={datePart}
                    onChange={(e) => setDatePart(e.target.value)}
                    className="h-8 text-xs"
                  >
                    <option value="year">Year</option>
                    <option value="month">Month</option>
                    <option value="day">Day</option>
                    <option value="dayofweek">Day of Week</option>
                    <option value="quarter">Quarter</option>
                  </Select>
                  <Button
                    size="sm"
                    className="w-full text-xs h-7"
                    disabled={!dateCol}
                    onClick={() =>
                      handleAddStep(
                        "extract_date_part",
                        { column: dateCol, part: datePart },
                        `Extract ${datePart} from ${dateCol}`
                      )
                    }
                  >
                    Extract Date Part
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Live Prepared Data Preview */}
      {preview.rows.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Prepared Data Preview</CardTitle>
            <CardDescription className="text-xs">
              Live sample of working dataframe after applying all enabled pipeline transformations.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[300px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center text-zinc-400">#</TableHead>
                    {preview.columns.map((c) => (
                      <TableHead key={c} className="whitespace-nowrap font-semibold">
                        {c}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((row, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-center font-mono text-[10px] text-zinc-400">
                        {idx + 1}
                      </TableCell>
                      {preview.columns.map((col) => (
                        <TableCell key={col} className="whitespace-nowrap font-mono text-[11px]">
                          {row[col] !== null && row[col] !== undefined ? String(row[col]) : "-"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
