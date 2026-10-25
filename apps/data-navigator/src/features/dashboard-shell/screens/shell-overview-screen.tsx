"use client";

import {
  AlertTriangle,
  Brain,
  Database,
  FileSpreadsheet,
  HardDrive,
  Keyboard,
  Layers,
  Radio,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useActivityStore } from "@/core/stores/activity-store";
import { useDataStore } from "@/core/stores/data-store";
import { PageHeader } from "@/features/dashboard-shell/components/page-header";
import { useShellStore } from "@/features/dashboard-shell/shell/shell-store";
import { useEngineInfo } from "@/features/dashboard-shell/shell/use-engine-info";
import { useLanStatus } from "@/features/dashboard-shell/shell/use-lan-status";
import { useModelStatus } from "@/features/dashboard-shell/shell/use-model-status";
import { useAppCommands } from "@/features/desktop/core/menu/app-commands";
import type { RegisteredDataset } from "@/platform/duckdb/duckdb";
import { deleteLocalDataset, listLocalDatasets } from "@/platform/duckdb/duckdb-fs";
import { useRuntimeMode } from "@/platform/runtime-mode";
import { getStorageInfo, type StorageInfo } from "@/platform/storage";
import { cn } from "@/shared/utils";

/**
 * Shell overview / diagnostics.
 *
 * Surfaces the live shell runtime — the resolved DuckDB engine, the local AI
 * model status, the LAN resting state, durable storage quota, and the persisted
 * layout state — all from real sources (no fabricated numbers). Useful as a
 * self-test surface for the offline-first wire-in this feature owns.
 */
export function ShellOverviewScreen() {
  const engine = useEngineInfo();
  const model = useModelStatus();
  const lan = useLanStatus();
  const online = useRuntimeMode((s) => s.mode === "online");
  const datasetCount = useDataStore((s) => s.datasets.length);
  const activityCount = useActivityStore((s) => s.events.length);
  const sidebarCollapsed = useShellStore((s) => s.sidebarCollapsed);

  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [datasets, setDatasets] = useState<RegisteredDataset[]>([]);
  const [datasetsLoading, setDatasetsLoading] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const refreshStorage = useCallback(() => {
    getStorageInfo()
      .then((info) => setStorage(info))
      .catch(() => {
        /* ignore — surface defaults */
      });
  }, []);

  const refreshDatasets = useCallback(async () => {
    setDatasetsLoading(true);
    try {
      const list = await listLocalDatasets();
      setDatasets(list);
    } catch {
      setDatasets([]);
    } finally {
      setDatasetsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStorage();
    void refreshDatasets();
  }, [refreshStorage, refreshDatasets]);

  useAppCommands("diagnostics", {
    refresh: () => {
      refreshStorage();
      void refreshDatasets();
    },
  });

  const handleDeleteDataset = async (id: string, name: string) => {
    try {
      await deleteLocalDataset(id);
      toast.success(`Dataset "${name}" supprimé du cache`);
      await refreshDatasets();
      refreshStorage();
    } catch {
      toast.error(`Impossible de supprimer le dataset "${name}"`);
    }
  };

  const handleClearAllCache = async () => {
    setClearingCache(true);
    try {
      for (const ds of datasets) {
        await deleteLocalDataset(ds.id);
      }
      toast.success("Cache Parquet DuckDB vidé avec succès");
      setConfirmClearOpen(false);
      await refreshDatasets();
      refreshStorage();
    } catch {
      toast.error("Erreur lors de la suppression du cache");
    } finally {
      setClearingCache(false);
    }
  };

  const totalCachedRows = datasets.reduce((acc, d) => acc + (d.rowCount || 0), 0);
  const estimatedParquetMB = (totalCachedRows * 32) / (1024 * 1024);

  const cards = [
    {
      icon: Database,
      label: "Moteur DuckDB",
      value: engine.label,
      hint:
        engine.engine === "native"
          ? "Moteur natif (processus principal)"
          : "Moteur WASM (navigateur)",
      tone: "text-teal-400",
    },
    {
      icon: model.kind === "ready" ? Sparkles : Brain,
      label: "Modèle IA local",
      value: model.label,
      hint:
        model.kind === "ready"
          ? `${model.providerId ?? "fournisseur"} · ${model.model ?? "modèle"}`
          : "Règles NL→SQL heuristiques hors-ligne",
      tone: model.kind === "ready" ? "text-emerald-400" : "text-blue-400",
    },
    ...(online
      ? [
          {
            icon: Radio,
            label: "Collaboration LAN",
            value: lan.state,
            hint: lan.state === "connected" ? `${lan.peerCount} pair(s)` : "Aucune session active",
            tone: lan.state === "connected" ? "text-emerald-400" : "text-muted-foreground",
          },
        ]
      : []),
    {
      icon: HardDrive,
      label: "Stockage persistant",
      value: storage ? `${storage.usedMB} / ${storage.quotaMB || "?"} Mo` : "Estimation…",
      hint: storage?.isPersistent ? "Persistance accordée" : "Non épinglé",
      tone: "text-amber-400",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Diagnostic & Vue d'ensemble du système"
        description="État d'exécution offline-first, moteur DuckDB, modèle IA local et stockage durable."
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-accent">
                  <Icon className={cn("h-5 w-5", card.tone)} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {card.label}
                  </div>
                  <div className="mt-0.5 truncate text-lg font-semibold capitalize text-foreground">
                    {card.value}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted-foreground">{card.hint}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Jeux de données" value={datasetCount} />
        <Stat label="Événements d'activité" value={activityCount} />
        <Stat label="Disposition latérale" value={sidebarCollapsed ? "Réduite" : "Développée"} />
      </div>

      {/* ── DuckDB Parquet Cache Management (Milestone 17) ── */}
      <div
        className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-xs"
        data-testid="duckdb-parquet-cache-panel"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Database className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Cache DuckDB & Tables Parquet
              </h2>
              <p className="text-xs text-muted-foreground">
                Fichiers Parquet optimisés pour requêtes analytiques instantanées sur 1M+
                transactions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                refreshStorage();
                void refreshDatasets();
              }}
              disabled={datasetsLoading}
            >
              <RefreshCw className={cn("size-3.5", datasetsLoading && "animate-spin")} />
              Actualiser
            </Button>
            {datasets.length > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                data-testid="clear-parquet-cache-btn"
                onClick={() => setConfirmClearOpen(true)}
                disabled={clearingCache}
              >
                <Trash2 className="size-3.5" />
                Vider le cache Parquet
              </Button>
            )}
          </div>
        </div>

        {/* Confirmation Banner */}
        {confirmClearOpen && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>
                Confirmer la suppression des {datasets.length} tables en cache (
                {totalCachedRows.toLocaleString("fr-FR")} lignes) ? Les fichiers sources locaux sur
                le disque ne seront pas effacés.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setConfirmClearOpen(false)}
              >
                Annuler
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-7 text-xs"
                onClick={handleClearAllCache}
                disabled={clearingCache}
                data-testid="confirm-clear-cache-btn"
              >
                {clearingCache ? "Suppression…" : "Confirmer"}
              </Button>
            </div>
          </div>
        )}

        {/* Cache KPI Cards */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border/70 bg-accent/30 p-3">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Tables en cache
            </span>
            <span className="mt-1 text-lg font-bold text-foreground tabular-nums block">
              {datasets.length}
            </span>
          </div>
          <div className="rounded-xl border border-border/70 bg-accent/30 p-3">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Lignes indexées
            </span>
            <span className="mt-1 text-lg font-bold text-teal-600 dark:text-teal-400 tabular-nums block">
              {totalCachedRows.toLocaleString("fr-FR")}
            </span>
          </div>
          <div className="rounded-xl border border-border/70 bg-accent/30 p-3">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Empreinte estimée
            </span>
            <span className="mt-1 text-lg font-bold text-foreground tabular-nums block">
              {estimatedParquetMB < 0.1 ? "< 1 Mo" : `~${estimatedParquetMB.toFixed(1)} Mo`}
            </span>
          </div>
        </div>

        {/* Datasets Table List */}
        <div className="mt-4">
          {datasets.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-8 text-center text-muted-foreground">
              <Layers className="size-8 stroke-[1.5] text-muted-foreground/40 mb-2" />
              <p className="text-xs font-medium text-foreground">
                Aucun dataset dans le cache Parquet
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 max-w-sm">
                Les fichiers CSV et Parquet importés sont automatiquement convertis et mis en cache
                pour accélérer vos requêtes.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70 overflow-hidden bg-background">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-foreground truncate">
                          {ds.displayName || ds.viewName}
                        </span>
                        <span className="rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono text-[9px] px-1.5 py-0.2 uppercase font-semibold">
                          {ds.sourceFormat}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-0.5">
                        <span className="tabular-nums">
                          {ds.rowCount.toLocaleString("fr-FR")} lignes
                        </span>
                        <span>·</span>
                        <span>{ds.columns.length} colonnes</span>
                        {ds.cachePath && (
                          <>
                            <span className="hidden sm:inline">·</span>
                            <span
                              className="hidden sm:inline truncate max-w-xs font-mono text-[10px]"
                              title={ds.cachePath}
                            >
                              {ds.cachePath.split("/").pop()}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    onClick={() => handleDeleteDataset(ds.id, ds.displayName || ds.viewName)}
                    data-testid={`delete-cached-dataset-${ds.id}`}
                  >
                    <Trash2 className="size-3.5 mr-1" />
                    Supprimer
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
          <Keyboard className="h-4 w-4 text-muted-foreground" />
          Keyboard shortcuts
        </div>
        <dl className="grid gap-2 sm:grid-cols-3">
          {[
            ["Command palette", "Ctrl / Cmd + K"],
            ["Toggle sidebar", "Ctrl / Cmd + B"],
          ].map(([label, keys]) => (
            <div key={label} className="flex items-center justify-between gap-2 text-xs">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="rounded-md border border-border bg-accent px-2 py-0.5 font-mono text-[11px] text-foreground">
                {keys}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 truncate text-base font-semibold text-foreground">{value}</div>
    </div>
  );
}
