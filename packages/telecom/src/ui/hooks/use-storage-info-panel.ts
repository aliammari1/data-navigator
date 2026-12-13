"use client";

import { DASHBOARD_UPLOAD_PATH } from "@dn/desktop";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { telecomRuntimeHost } from "../host-runtime-ports";

export function useStorageInfoPanel(tableName?: string | null, datasetId?: string | null) {
  const host = telecomRuntimeHost.get();
  const { push } = host.useNavigation();
  const removeLocalDataset = host.useRemoveLocalDataset();
  const [clearing, setClearing] = useState(false);
  const [datasetCount, setDatasetCount] = useState<number | null>(null);

  const targetDatasetKey = useMemo(
    () => datasetId?.trim() || tableName?.trim() || null,
    [datasetId, tableName],
  );

  const refresh = useCallback(async () => {
    const datasets = await telecomRuntimeHost
      .get()
      .listLocalDatasets()
      .catch(() => []);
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
      const datasets = await host.listLocalDatasets().catch(() => []);
      const dataset = datasets.find(
        (item) =>
          item.id === targetDatasetKey ||
          item.viewName === targetDatasetKey ||
          item.displayName === targetDatasetKey,
      );
      const datasetIdToDelete = dataset?.id ?? targetDatasetKey;

      setDatasetCount(await removeLocalDataset(datasetIdToDelete));

      toast.success("Dataset supprimé du cache local");

      // Navigate to upload screen with onboarding hero animation
      push(DASHBOARD_UPLOAD_PATH);
    } catch {
      toast.error("Échec de la suppression du cache");
    } finally {
      setClearing(false);
    }
  };

  return { clearing, datasetCount, targetDatasetKey, refresh, clearDatasetCache };
}
