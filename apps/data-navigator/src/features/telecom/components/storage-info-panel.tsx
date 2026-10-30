"use client";

import { Database, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useStorageInfoPanel } from "@/features/telecom/hooks/use-storage-info-panel";
import { Section } from "./section";

interface StorageInfoPanelProps {
  tableName?: string | null;
  datasetId?: string | null;
}

export function StorageInfoPanel({ tableName, datasetId }: StorageInfoPanelProps) {
  const { clearing, datasetCount, targetDatasetKey, clearDatasetCache } = useStorageInfoPanel(
    tableName,
    datasetId,
  );

  return (
    <Section title="Stockage local" icon={<Database className="h-4 w-4" />}>
      <div className="space-y-4">
        <p className="text-[11px] text-muted-foreground">
          Espace disque global et stockage persistant sont gérés dans{" "}
          <Link href="/dashboard/settings?tab=storage" className="text-primary underline">
            Réglages › Stockage
          </Link>
          .
        </p>

        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Database className="h-3.5 w-3.5 text-primary" />
                Cache dataset DuckDB
              </div>

              <div className="mt-1 text-[11px] text-muted-foreground">
                {datasetCount === null
                  ? "Catalogue local DuckDB"
                  : `${datasetCount} dataset${datasetCount === 1 ? "" : "s"} dans le catalogue local`}
              </div>

              {targetDatasetKey && (
                <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                  Actif: {targetDatasetKey}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={clearDatasetCache}
              disabled={clearing || !targetDatasetKey}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-red-600 transition-colors hover:bg-red-500/20 disabled:opacity-50 dark:text-red-400"
            >
              {clearing ? (
                <RefreshCw className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              Supprimer
            </button>
          </div>
        </div>
      </div>
    </Section>
  );
}
