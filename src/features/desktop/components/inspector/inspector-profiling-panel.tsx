"use client";

import { Search, Terminal, X } from "lucide-react";
import type { Dataset } from "@/core/stores/data-store";

export interface InspectorProfilingPanelProps {
  datasetEntity: Dataset;
  columnSearch: string;
  onColumnSearchChange: (value: string) => void;
  filteredColumns: Dataset["columns"];
  onAnalyzeColumnSql: (columnName: string) => void;
}

export function InspectorProfilingPanel({
  datasetEntity,
  columnSearch,
  onColumnSearchChange,
  filteredColumns,
  onAnalyzeColumnSql,
}: InspectorProfilingPanelProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-foreground">
          Profil des colonnes ({datasetEntity.columns.length})
        </h3>
        <span className="text-[10px] text-muted-foreground">
          Qualité : {datasetEntity.qualityScore ?? 100}%
        </span>
      </div>

      {/* Column Search */}
      <div
        className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
        style={{
          background: "var(--glass-bg)",
          borderColor: "var(--glass-hairline)",
        }}
      >
        <Search className="size-3.5 text-muted-foreground" />
        <input
          type="text"
          value={columnSearch}
          onChange={(e) => onColumnSearchChange(e.target.value)}
          placeholder="Filtrer les colonnes…"
          className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        {columnSearch && (
          <button
            type="button"
            onClick={() => onColumnSearchChange("")}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        )}
      </div>

      {/* Columns List */}
      <div className="flex flex-col gap-1.5">
        {filteredColumns.map((col) => (
          <div
            key={col.name}
            className="flex items-center justify-between gap-2 rounded-lg border p-2 transition-colors hover:bg-foreground/5"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-hairline)",
            }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-xs font-medium text-foreground">{col.name}</span>
                <span className="rounded bg-primary/10 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-primary">
                  {col.type}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {col.nullCount > 0
                  ? `${col.nullCount.toLocaleString("fr-FR")} valeur(s) nulle(s)`
                  : "100% complet (aucune valeur nulle)"}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onAnalyzeColumnSql(col.name)}
              title="Analyser cette colonne en SQL"
              className="rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
            >
              <Terminal className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
