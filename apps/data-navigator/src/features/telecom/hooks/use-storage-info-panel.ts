"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { queryKeys } from "@/core/queries/keys";
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import { useDataStore } from "@/core/stores/data-store";
import { DASHBOARD_UPLOAD_PATH } from "@/features/dashboard-shell/shell/first-import-journey";
import { useTelecomStore } from "@/features/telecom/store";
import { listRegisteredDatasets } from "@/platform/duckdb/duckdb";
import { deleteLocalDataset, listLocalDatasets } from "@/platform/duckdb/duckdb-fs";

export function useStorageInfoPanel(tableName?: string | null, datasetId?: string | null) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [clearing, setClearing] = useState(false);
  const [datasetCount, setDatasetCount] = useState<number | null>(null);

  const targetDatasetKey = useMemo(
    () => datasetId?.trim() || tableName?.trim() || null,
    [datasetId, tableName],
  );

  const refresh = useCallback(async () => {
    const datasets = await listLocalDatasets().catch(() => []);
    setDatasetCount(datasets.length);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const clearDatasetCache = async () => {
    if (!targetDatasetKey) {
      toast.error("Aucun dataset actif à supprimer");
      return;
    }
    setClearing(true);
    try {
      const datasets = await listLocalDatasets().catch(() => []);
      const dataset = datasets.find(
        (item) =>
          item.id === targetDatasetKey ||
          item.viewName === targetDatasetKey ||
          item.displayName === targetDatasetKey,
      );
      const datasetIdToDelete = dataset?.id ?? targetDatasetKey;

      await deleteLocalDataset(datasetIdToDelete);

      // 1. Remove from data store
      useDataStore.getState().removeDataset(datasetIdToDelete);

      // 2. Fetch fresh catalog from DuckDB and sync store
      const remaining = await listRegisteredDatasets().catch(() => []);
      setDatasetCount(remaining.length);
      useDataStore.getState().replaceDatasetsFromCatalog(remaining);

      // 3. Reset telecom session and general telecom state
      useTelecomSessionStore.getState().setSession({
        tableName: "",
        fileName: "",
        reportDate: "",
      });
      useTelecomSessionStore.getState().setTableName("");
      useTelecomStore.getState().resetSession();

      // 4. Invalidate & clear all cached queries for telecom & datasets
      queryClient.removeQueries({ queryKey: ["telecom"] });
      queryClient.removeQueries({ queryKey: ["datasets"] });
      queryClient.removeQueries({ queryKey: queryKeys.datasets.all() });
      await queryClient.invalidateQueries();

      toast.success("Dataset supprimé du cache local");

      // 5. Navigate to upload screen with onboarding hero animation
      router.push(DASHBOARD_UPLOAD_PATH);
    } catch {
      toast.error("Échec de la suppression du cache");
    } finally {
      setClearing(false);
    }
  };

  return { clearing, datasetCount, targetDatasetKey, refresh, clearDatasetCache };
}
