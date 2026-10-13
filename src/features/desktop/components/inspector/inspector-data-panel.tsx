"use client";

import { Loader2 } from "lucide-react";

export interface InspectorDataPanelProps {
  previewLoading: boolean;
  previewRows: Record<string, unknown>[] | undefined;
}

export function InspectorDataPanel({ previewLoading, previewRows }: InspectorDataPanelProps) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-xs font-semibold text-foreground">Aperçu direct (10 lignes)</h3>
        <p className="text-[10px] text-muted-foreground">Moteur DuckDB connecté en temps réel</p>
      </div>

      {previewLoading ? (
        <div className="flex h-36 flex-col items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="size-5 animate-spin text-primary" />
          <span className="text-xs">Chargement des données…</span>
        </div>
      ) : previewRows && previewRows.length > 0 ? (
        <div
          className="overflow-x-auto rounded-xl border"
          style={{
            background: "var(--glass-bg)",
            borderColor: "var(--glass-hairline)",
          }}
        >
          <table className="w-full border-collapse font-mono text-[11px]">
            <thead className="border-b bg-foreground/5">
              <tr>
                <th className="px-2 py-1.5 text-center text-[10px] text-muted-foreground">#</th>
                {Object.keys(previewRows[0]).map((col) => (
                  <th key={col} className="px-2.5 py-1.5 text-left font-semibold text-foreground">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/20">
              {previewRows.map((row, idx) => (
                <tr key={`r-${idx}`} className="hover:bg-foreground/5">
                  <td className="px-2 py-1 text-center text-[10px] text-muted-foreground">
                    {idx + 1}
                  </td>
                  {Object.keys(previewRows[0]).map((col) => {
                    const val = row[col];
                    return (
                      <td key={col} className="max-w-[140px] truncate px-2.5 py-1 text-[11px]">
                        {val === null || val === undefined ? (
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
        </div>
      ) : (
        <div className="flex h-28 items-center justify-center text-xs text-muted-foreground">
          Aucune ligne disponible dans ce jeu de données.
        </div>
      )}
    </div>
  );
}
