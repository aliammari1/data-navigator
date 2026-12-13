"use client";

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { Input } from "@dn/ui/input";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Hash,
  Layers,
  LineChart,
  Loader2,
  Search,
  Sparkles,
  TableProperties,
  Type,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatBytes, formatCellNumber, formatFillRate } from "../../model/format.js";
import type { CatalogDataset } from "../../types.js";

function getColumnTypeIcon(type: string) {
  switch (type) {
    case "number":
      return <Hash className="size-3.5 text-blue-500" />;
    case "date":
      return <Calendar className="size-3.5 text-amber-500" />;
    case "string":
      return <Type className="size-3.5 text-emerald-500" />;
    default:
      return <Layers className="size-3.5 text-muted-foreground" />;
  }
}

/** Dataset the explorer lists: catalog metadata plus the legacy physical table name. */
export type DataExplorerDataset = CatalogDataset & { tableName: string };

/** Host dependencies injected into `DataExplorerScreen`; state comes from the app-owned data store. */
export interface DataExplorerPorts {
  datasets: DataExplorerDataset[];
  activeDatasetId: string | null;
  runReadOnlyQuery(sql: string): Promise<Record<string, unknown>[]>;
  openApp(appId: string, options?: { props?: Record<string, unknown> }): void;
  exportDatasetToCsv(tableName: string, filename: string): Promise<void>;
}

export interface DataExplorerScreenProps {
  initialDatasetId?: string;
  ports: DataExplorerPorts;
}

export function DataExplorerScreen({ initialDatasetId, ports }: DataExplorerScreenProps) {
  const { datasets, activeDatasetId, runReadOnlyQuery, openApp, exportDatasetToCsv } = ports;

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialDatasetId && datasets.some((d) => d.id === initialDatasetId))
      return initialDatasetId;
    if (activeDatasetId && datasets.some((d) => d.id === activeDatasetId)) return activeDatasetId;
    return datasets[0]?.id || "";
  });

  const [activeTab, setActiveTab] = useState<"data" | "schema" | "quality">("data");
  const [page, setPage] = useState(0);
  const pageSize = 50;

  const currentDataset = useMemo(() => {
    return datasets.find((d) => d.id === selectedId) || datasets[0] || null;
  }, [datasets, selectedId]);

  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState("");

  const tableName =
    currentDataset?.viewName ||
    currentDataset?.tableName ||
    currentDataset?.id ||
    currentDataset?.name ||
    "transactions";

  const fetchRows = useCallback(async () => {
    if (!currentDataset) return;
    setLoading(true);
    setError(null);
    try {
      const offset = page * pageSize;
      const sql = `SELECT * FROM "${tableName}" LIMIT ${pageSize} OFFSET ${offset};`;
      const result = await runReadOnlyQuery(sql);
      setRows(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement des données.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [currentDataset, tableName, page]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset page when active dataset changes
  useEffect(() => {
    setPage(0);
  }, [selectedId]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  const filteredRows = useMemo(() => {
    if (!filterQuery.trim()) return rows;
    const q = filterQuery.toLowerCase();
    return rows.filter((r) =>
      Object.entries(r).some(
        ([name, value]) =>
          String(value ?? "")
            .toLowerCase()
            .includes(q) ||
          ((typeof value === "number" || typeof value === "bigint") &&
            formatCellNumber(value, name).includes(q)),
      ),
    );
  }, [rows, filterQuery]);

  const totalPages = currentDataset ? Math.ceil(currentDataset.rowCount / pageSize) : 1;

  if (!currentDataset) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-muted-foreground">
        <Database className="size-12 stroke-1 text-muted-foreground/40 mb-3" />
        <h2 className="text-base font-semibold text-foreground">Aucune donnée à explorer</h2>
        <p className="max-w-sm text-sm leading-relaxed mt-1">
          Importez un fichier pour parcourir ses lignes, filtrer les résultats et vérifier ses
          colonnes.
        </p>
        <Button size="sm" className="mt-4" onClick={() => openApp("upload")}>
          Importer des données
        </Button>
      </div>
    );
  }

  const missing = currentDataset.columns.reduce((sum, column) => sum + column.nullCount, 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      {/* ── Top Header ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Database className="size-4.5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold leading-tight">{currentDataset.name}</h1>
              <Badge variant="outline" className="font-mono text-[10px]">
                {currentDataset.format.toUpperCase()}
              </Badge>
              <Badge variant="secondary" className="font-mono text-[10px]">
                {currentDataset.rowCount.toLocaleString("fr-FR")} lignes
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {currentDataset.columns.length} colonnes · Score qualité :{" "}
              {currentDataset.qualityScore.toLocaleString("fr-FR")}
              {"\u00a0%"}
            </p>
          </div>
        </div>

        {/* Dataset selector + Actions */}
        <div className="flex items-center gap-2">
          {datasets.length > 1 && (
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.rowCount} lig.)
                </option>
              ))}
            </select>
          )}

          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={() =>
              openApp("charts", {
                props: { initialDatasetId: currentDataset.id },
              })
            }
          >
            <BarChart3 className="size-3.5" />
            <span className="hidden sm:inline">Graphiques</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={() => void exportDatasetToCsv(tableName, `${currentDataset.name}.csv`)}
          >
            <Download className="size-3.5" />
            <span className="hidden sm:inline">CSV</span>
          </Button>
        </div>
      </header>

      {/* ── Tabs Navigation ── */}
      <div className="flex items-center gap-1 border-b border-border bg-muted/20 px-4 py-1.5 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("data")}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
            activeTab === "data"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <TableProperties className="size-3.5" />
          Aperçu des données
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("schema")}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
            activeTab === "schema"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Layers className="size-3.5" />
          Schéma & Profil des colonnes ({currentDataset.columns.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("quality")}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
            activeTab === "quality"
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <CheckCircle2 className="size-3.5" />
          Qualité & Métriques
        </button>
      </div>

      {/* ── Tab Content ── */}
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {activeTab === "data" && (
          <div className="flex h-full min-h-0 flex-col">
            {/* Filter & Pagination header */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="relative w-56 sm:w-72">
                <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Filtrer les lignes affichées…"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  Lignes {page * pageSize + 1} à{" "}
                  {Math.min((page + 1) * pageSize, currentDataset.rowCount)} sur{" "}
                  {currentDataset.rowCount}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    disabled={page === 0 || loading}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Précédent
                  </Button>
                  <span className="font-mono text-xs px-1">
                    {page + 1} / {Math.max(1, totalPages)}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    disabled={page >= totalPages - 1 || loading}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Suivant
                  </Button>
                </div>
              </div>
            </div>

            {/* Table */}
            {loading ? (
              <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Chargement des lignes…
              </div>
            ) : error ? (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                {error}
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                {filterQuery
                  ? "Aucune ligne ne correspond à votre recherche."
                  : "Cette table ne contient aucune ligne."}
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-border bg-card shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 backdrop-blur-xs font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 w-12 text-center border-r font-mono text-[10px]">
                        #
                      </th>
                      {currentDataset.columns.map((col) => (
                        <th
                          key={col.name}
                          className="px-3 py-2 border-r last:border-r-0 whitespace-nowrap"
                        >
                          <div className="flex items-center gap-1.5">
                            {getColumnTypeIcon(col.type)}
                            <span>{col.name}</span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono text-[11px]">
                    {filteredRows.map((row, i) => (
                      <tr
                        key={`r-${page * pageSize + i}`}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <td className="px-3 py-1.5 text-center text-muted-foreground border-r select-none bg-muted/20">
                          {page * pageSize + i + 1}
                        </td>
                        {currentDataset.columns.map((col) => {
                          const val = row[col.name];
                          return (
                            <td
                              key={col.name}
                              className={`px-3 py-1.5 border-r last:border-r-0 max-w-xs truncate ${col.type === "number" ? "text-right tabular-nums" : ""}`}
                            >
                              {val === null || val === undefined ? (
                                <span className="text-muted-foreground/50 italic">null</span>
                              ) : typeof val === "boolean" ? (
                                <span
                                  className={
                                    val ? "text-emerald-600 font-semibold" : "text-rose-600"
                                  }
                                >
                                  {String(val)}
                                </span>
                              ) : typeof val === "number" || typeof val === "bigint" ? (
                                formatCellNumber(val, col.name)
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "schema" && (
          <div className="rounded-lg border border-border bg-card overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Colonne</th>
                  <th className="px-3 py-2.5 w-28">Type déduit</th>
                  <th className="px-3 py-2.5 w-24 text-right">Valeurs uniques</th>
                  <th className="px-3 py-2.5 w-24 text-right">Valeurs nulles</th>
                  <th className="px-3 py-2.5 w-36">Min / Max</th>
                  <th className="px-4 py-2.5">Échantillon</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {currentDataset.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-2.5 font-medium text-foreground flex items-center gap-2">
                      {getColumnTypeIcon(col.type)}
                      <span className="font-mono">{col.name}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className="font-mono text-[10px] capitalize">
                        {col.type}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                      {col.distinctCount.toLocaleString("fr-FR")}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      <span
                        className={
                          col.nullCount > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-muted-foreground"
                        }
                      >
                        {col.nullCount.toLocaleString("fr-FR")}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground truncate max-w-xs">
                      {col.min !== undefined && col.max !== undefined
                        ? `${col.min} → ${col.max}`
                        : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground truncate max-w-sm">
                      {Array.isArray(col.sample) && col.sample.length > 0
                        ? col.sample.slice(0, 4).join(", ")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "quality" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-card p-4 shadow-2xs">
              <div className="text-xs font-medium text-muted-foreground">
                Score de qualité globale
              </div>
              <div className="mt-2 text-2xl font-bold text-primary">
                {currentDataset.qualityScore} %
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                Basé sur la complétude des colonnes et la cohérence des types.
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4 shadow-2xs">
              <div className="text-xs font-medium text-muted-foreground">Volume de données</div>
              <div className="mt-2 text-2xl font-bold text-foreground">
                {currentDataset.rowCount.toLocaleString("fr-FR")}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground font-mono">
                {currentDataset.columns.length} colonnes au total
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4 shadow-2xs">
              <div className="text-xs font-medium text-muted-foreground">
                Taille estimée en mémoire
              </div>
              <div className="mt-2 text-2xl font-bold text-foreground">
                {formatBytes(currentDataset.sizeBytes)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                Cache Parquet / DuckDB optimisé
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4 shadow-2xs">
              <div className="text-xs font-medium text-muted-foreground">
                Complétude des données
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatFillRate(missing, currentDataset.rowCount * currentDataset.columns.length)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {missing.toLocaleString("fr-FR")} valeurs manquantes
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
