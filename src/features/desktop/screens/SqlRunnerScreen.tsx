"use client";

import {
  AlertCircle,
  Check,
  Clock,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  TableProperties,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDataStore } from "@/core/stores/data-store";
import { askMoudir } from "@/features/desktop/core/moudir-bridge";
import {
  copyToClipboard,
  exportRowsToCsv,
  exportRowsToJson,
} from "@/features/desktop/lib/data-exporter";
import { useDesktopActions } from "@/features/desktop/store/desktop-store";
import { runReadOnlyQuery } from "@/platform/duckdb/duckdb";
import { assertReadOnlySql } from "@/platform/duckdb/sql-guard";

export interface SqlRunnerProps {
  initialQuery?: string;
  initialDatasetId?: string;
}

interface QueryPreset {
  label: string;
  description: string;
  sql: (tableName: string) => string;
}

const QUERY_PRESETS: QueryPreset[] = [
  {
    label: "Aperçu (25 lignes)",
    description: "Récupère les 25 premières lignes de la table",
    sql: (t) => `SELECT * FROM "${t}" LIMIT 25;`,
  },
  {
    label: "Comptage total",
    description: "Compte le nombre total d'enregistrements",
    sql: (t) => `SELECT COUNT(*) AS total_lignes FROM "${t}";`,
  },
  {
    label: "Colonnes & Échantillon",
    description: "Aperçu structuré des 10 premiers enregistrements",
    sql: (t) => `SELECT * FROM "${t}" LIMIT 10;`,
  },
];

export function SqlRunnerScreen({ initialQuery, initialDatasetId }: SqlRunnerProps) {
  const datasets = useDataStore((s) => s.datasets);
  const activeDatasetId = useDataStore((s) => s.activeDatasetId);
  const { openApp } = useDesktopActions();

  // Find target dataset
  const targetDataset = useMemo(() => {
    if (initialDatasetId) {
      return datasets.find((d) => d.id === initialDatasetId) ?? datasets[0];
    }
    if (activeDatasetId) {
      return datasets.find((d) => d.id === activeDatasetId) ?? datasets[0];
    }
    return datasets[0];
  }, [datasets, initialDatasetId, activeDatasetId]);

  const defaultTable = targetDataset?.name ?? targetDataset?.id ?? "transactions";

  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(targetDataset?.id ?? "");
  const [query, setQuery] = useState<string>(() => {
    if (initialQuery) return initialQuery;
    return `SELECT * FROM "${defaultTable}" LIMIT 25;`;
  });

  const [results, setResults] = useState<Record<string, unknown>[] | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [executionTimeMs, setExecutionTimeMs] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  // If initialQuery or dataset changes externally, update editor
  useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);

  const handleRunQuery = useCallback(
    async (queryToRun?: string) => {
      const sqlToExecute = typeof queryToRun === "string" ? queryToRun : query;
      if (!sqlToExecute.trim()) return;
      setRunning(true);
      setError(null);
      const start = performance.now();

      try {
        const sanitized = assertReadOnlySql(sqlToExecute);
        const rows = await runReadOnlyQuery(sanitized);
        const duration = Math.round(performance.now() - start);
        setResults(rows);
        setExecutionTimeMs(duration);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur d'exécution de la requête.");
        setResults(null);
        setExecutionTimeMs(null);
      } finally {
        setRunning(false);
      }
    },
    [query],
  );

  // Execute on mount if query provided
  // biome-ignore lint/correctness/useExhaustiveDependencies: run initial query on mount only
  useEffect(() => {
    const q = initialQuery || query;
    if (q.trim()) {
      void handleRunQuery(q);
    }
  }, []);

  const handleSelectDataset = (id: string) => {
    setSelectedDatasetId(id);
    const ds = datasets.find((d) => d.id === id);
    if (ds) {
      setQuery(`SELECT * FROM "${ds.name}" LIMIT 25;`);
    }
  };

  const handleApplyPreset = (preset: QueryPreset) => {
    const ds = datasets.find((d) => d.id === selectedDatasetId) || targetDataset;
    const tableName = ds?.name ?? defaultTable;
    setQuery(preset.sql(tableName));
  };

  const handleExportCsv = () => {
    if (!results?.length) return;
    exportRowsToCsv(results, `requete-${Date.now()}.csv`);
  };

  const handleExportJson = () => {
    if (!results?.length) return;
    exportRowsToJson(results, `requete-${Date.now()}.json`);
  };

  const handleCopyQuery = async () => {
    await copyToClipboard(query);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAskMoudir = () => {
    const previewSummary = results?.length
      ? `La requête a retourné ${results.length} lignes en ${executionTimeMs}ms. Exemple de ligne: ${JSON.stringify(results[0])}`
      : "La requête n'a pas encore retourné de résultat ou a échoué.";

    askMoudir(
      `Analyse la requête SQL suivante et ses résultats :\n\`\`\`sql\n${query}\n\`\`\`\n${previewSummary}\nExplique ce qu'elle montre et comment l'optimiser ou l'exploiter.`,
      {
        datasetId: selectedDatasetId || targetDataset?.id,
        openApp,
      },
    );
  };

  // Keyboard shortcut: Cmd/Ctrl + Enter to execute
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void handleRunQuery();
    }
  };

  // Columns in results
  const resultColumns = useMemo(() => {
    if (!results?.length) return [];
    return Object.keys(results[0]);
  }, [results]);

  return (
    <div className="flex h-full w-full flex-col bg-background text-foreground">
      {/* Top action toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1 text-xs">
            <TableProperties className="size-3.5 text-primary" />
            <span className="font-medium">Table source :</span>
            <select
              value={selectedDatasetId}
              onChange={(e) => handleSelectDataset(e.target.value)}
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-none"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id} className="bg-popover text-popover-foreground">
                  {ds.name} ({ds.rowCount} lignes)
                </option>
              ))}
            </select>
          </div>

          {/* Quick presets */}
          <div className="hidden items-center gap-1 sm:flex">
            {QUERY_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="rounded-md border border-border/60 bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground transition hover:border-border hover:bg-muted hover:text-foreground"
                title={preset.description}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleRunQuery()}
            disabled={running || !query.trim()}
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 active:scale-95 disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5 fill-current" />
            )}
            <span>Exécuter</span>
            <span className="hidden text-[10px] opacity-75 md:inline">(Ctrl+Entrée)</span>
          </button>

          <button
            type="button"
            onClick={handleAskMoudir}
            className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary transition hover:bg-primary/20"
            title="Analyser la requête avec Moudir IA"
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">IA Moudir</span>
          </button>
        </div>
      </div>

      {/* SQL Editor Area */}
      <div className="relative border-b border-border bg-muted/20">
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Écrivez votre requête SQL DuckDB ici (ex: SELECT * FROM transactions LIMIT 50;)..."
          rows={5}
          spellCheck={false}
          className="w-full resize-y bg-transparent p-3 font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
          style={{ fontFamily: "var(--font-nerd), monospace" }}
        />

        <div className="flex items-center justify-between border-t border-border/40 px-3 py-1.5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <Code2 className="size-3.5 text-primary" />
            <span>Moteur DuckDB SQL sécurisé (Lecture seule)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyQuery}
              className="flex items-center gap-1 hover:text-foreground"
            >
              {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
              <span>{copied ? "Copié" : "Copier le SQL"}</span>
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="flex items-center gap-1 hover:text-foreground"
            >
              <RotateCcw className="size-3" />
              <span>Effacer</span>
            </button>
          </div>
        </div>
      </div>

      {/* Query Status / Metrics Bar */}
      <div className="flex items-center justify-between border-b border-border bg-card/30 px-4 py-2 text-xs">
        <div className="flex items-center gap-3">
          {executionTimeMs !== null && (
            <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
              <Clock className="size-3.5" />
              <span>{executionTimeMs} ms</span>
            </span>
          )}
          {results && (
            <span className="text-muted-foreground">
              <strong className="text-foreground">{results.length}</strong> ligne(s) retournée(s)
            </span>
          )}
          {resultColumns.length > 0 && (
            <span className="text-muted-foreground">
              <strong className="text-foreground">{resultColumns.length}</strong> colonne(s)
            </span>
          )}
        </div>

        {results && results.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <Download className="size-3" />
              <span>Exporter CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <FileSpreadsheet className="size-3" />
              <span>JSON</span>
            </button>
          </div>
        )}
      </div>

      {/* Results or Error view */}
      <div className="relative flex-1 overflow-auto">
        {error && (
          <div className="m-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Échec de la requête SQL</p>
              <p className="mt-1 font-mono text-[11px] leading-relaxed opacity-90">{error}</p>
            </div>
          </div>
        )}

        {running && (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-xs">Exécution de la requête DuckDB…</span>
          </div>
        )}

        {!running && !error && results && results.length > 0 && (
          <table className="w-full border-collapse text-left font-mono text-xs">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/90 backdrop-blur-sm">
              <tr>
                <th className="w-10 border-r border-border/40 px-2.5 py-2 text-center text-[10px] font-bold text-muted-foreground">
                  #
                </th>
                {resultColumns.map((col) => (
                  <th
                    key={col}
                    className="border-r border-border/40 px-3 py-2 text-[11px] font-semibold text-foreground last:border-r-0"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {results.map((row, idx) => (
                <tr
                  key={`row-${idx}`}
                  className="transition-colors hover:bg-muted/40 even:bg-muted/10"
                >
                  <td className="border-r border-border/40 px-2.5 py-1.5 text-center text-[10px] text-muted-foreground">
                    {idx + 1}
                  </td>
                  {resultColumns.map((col) => {
                    const val = row[col];
                    const isNull = val === null || val === undefined;
                    return (
                      <td
                        key={col}
                        className="max-w-xs truncate border-r border-border/40 px-3 py-1.5 text-[11px] last:border-r-0"
                      >
                        {isNull ? (
                          <span className="italic text-muted-foreground/60">null</span>
                        ) : typeof val === "object" ? (
                          JSON.stringify(val)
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
        )}

        {!running && !error && results && results.length === 0 && (
          <div className="flex h-48 flex-col items-center justify-center gap-1.5 text-muted-foreground">
            <Check className="size-6 text-primary" />
            <p className="text-xs font-medium text-foreground">Requête exécutée avec succès</p>
            <p className="text-[11px]">Aucune ligne ne correspond aux critères.</p>
          </div>
        )}

        {!running && !error && !results && (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-muted-foreground">
            <HelpCircle className="size-6 opacity-40" />
            <p className="text-xs">Saisissez une requête SQL et cliquez sur Exécuter.</p>
          </div>
        )}
      </div>
    </div>
  );
}
