import React, { useEffect, useState, useRef } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  RefreshCw,
  Hash,
  Type,
  Calendar,
  ToggleLeft,
  Key,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/Table";
import { Select } from "@/components/ui/Select";
import { api, SchemaColumn } from "@/lib/api";
import { translations, Language } from "@/lib/i18n";

interface DataPageProps {
  lang: Language;
  onDatasetLoaded: () => void;
}

export function DataPage({ lang, onDatasetLoaded }: DataPageProps) {
  const t = translations[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [schema, setSchema] = useState<SchemaColumn[]>([]);
  const [preview, setPreview] = useState<{
    rows: Record<string, any>[];
    columns: string[];
    total_rows: number;
    total_cols: number;
  }>({ rows: [], columns: [], total_rows: 0, total_cols: 0 });

  const loadDataDetails = async () => {
    try {
      setLoading(true);
      const [schemaData, previewData] = await Promise.all([
        api.getSchema().catch(() => []),
        api.getPreview(15).catch(() => ({ rows: [], columns: [], total_rows: 0, total_cols: 0 })),
      ]);
      setSchema(schemaData);
      setPreview(previewData);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDataDetails();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      await api.uploadDataset(file);
      onDatasetLoaded();
      await loadDataDetails();
    } catch (err: any) {
      alert(`Upload error: ${err.message}`);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleTypeOverride = async (column: string, newType: string) => {
    try {
      await api.overrideType(column, newType);
      await loadDataDetails();
      onDatasetLoaded();
    } catch (err: any) {
      alert(`Failed to override type: ${err.message}`);
    }
  };

  const getSemTypeIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case "numeric":
        return <Hash className="h-3.5 w-3.5 text-blue-500" />;
      case "categorical":
        return <Type className="h-3.5 w-3.5 text-purple-500" />;
      case "datetime":
        return <Calendar className="h-3.5 w-3.5 text-emerald-500" />;
      case "boolean":
        return <ToggleLeft className="h-3.5 w-3.5 text-amber-500" />;
      case "id":
        return <Key className="h-3.5 w-3.5 text-zinc-500" />;
      default:
        return <Type className="h-3.5 w-3.5 text-zinc-500" />;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Title */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {t.data.title}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {t.data.subtitle}
        </p>
      </div>

      {/* Upload Dropzone */}
      <Card>
        <CardContent className="p-6">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.parquet,.json"
            className="hidden"
            onChange={handleFileUpload}
          />
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-zinc-200 bg-zinc-50/50 p-8 text-center transition-colors hover:border-zinc-400 hover:bg-zinc-100/50 cursor-pointer dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
              <UploadCloud className="h-5 w-5" />
            </div>
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {uploading ? t.common.loading : t.data.dropzoneTitle}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {t.data.dropzoneSubtitle}
            </p>
            <Button size="sm" variant="outline" className="mt-4 text-xs" disabled={uploading}>
              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
              Select File
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Schema Profiling */}
      {schema.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-sm">{t.data.schemaTitle}</CardTitle>
              <CardDescription className="text-xs">
                {preview.total_rows.toLocaleString()} rows × {preview.total_cols} columns
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={loadDataDetails} className="h-8">
              <RefreshCw className="h-3.5 w-3.5 text-zinc-500" />
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-1/5">{t.data.colName}</TableHead>
                  <TableHead className="w-1/5">{t.data.semType}</TableHead>
                  <TableHead className="w-1/6">{t.data.uniqueValues}</TableHead>
                  <TableHead className="w-1/6">{t.data.missingValues}</TableHead>
                  <TableHead className="w-1/4">{t.data.examples}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schema.map((col) => (
                  <TableRow key={col.name}>
                    <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                      {col.name}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        {getSemTypeIcon(col.sem_type)}
                        <Select
                          value={col.sem_type}
                          onChange={(e) => handleTypeOverride(col.name, e.target.value)}
                          className="h-7 w-32 text-xs py-0"
                        >
                          <option value="numeric">numeric</option>
                          <option value="categorical">categorical</option>
                          <option value="datetime">datetime</option>
                          <option value="boolean">boolean</option>
                          <option value="text">text</option>
                          <option value="id">id</option>
                        </Select>
                      </div>
                    </TableCell>
                    <TableCell className="text-zinc-600 dark:text-zinc-400">
                      {col.n_unique.toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {col.n_missing > 0 ? (
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          {col.n_missing} ({col.pct_missing}%)
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">0 (0.0%)</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {col.sample_values.map((v, i) => (
                          <span
                            key={i}
                            className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 truncate max-w-[100px]"
                            title={v}
                          >
                            {v}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Data Preview Table */}
      {preview.rows.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">{t.data.previewTitle}</CardTitle>
            <CardDescription className="text-xs">{t.data.showingFirst}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[360px] overflow-auto">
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
