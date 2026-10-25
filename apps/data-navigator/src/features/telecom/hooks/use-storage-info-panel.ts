"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { deleteLocalDataset, listLocalDatasets } from "@/platform/duckdb/duckdb-fs";

export function useStorageInfoPanel(tableName?: string | null, datasetId?: string | null) {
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
      const datasets = await listLocalDatasets();
      const dataset = datasets.find(
        (item) =>
          item.id === targetDatasetKey ||
          item.viewName === targetDatasetKey ||
          item.displayName === targetDatasetKey,
      );
      if (!dataset) {
        toast.error("Dataset introuvable dans le catalogue local");
        return;
      }
      await deleteLocalDataset(dataset.id);
      toast.success("Dataset supprimé du cache local");
      await refresh();
    } catch {
      toast.error("Échec de la suppression du cache");
    } finally {
      setClearing(false);
    }
  };

  return { clearing, datasetCount, targetDatasetKey, refresh, clearDatasetCache };
}
