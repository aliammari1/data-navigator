"use client";

import { useMemo } from "react";
import type { Dataset } from "@/core/stores/data-store";
import { getDatasetReportDate, isTelecomDataset } from "@/features/telecom/lib/telecom-dataset";

function getDatasetViewName(
  dataset:
    | {
        tableName?: string;
        viewName?: string;
      }
    | null
    | undefined,
): string {
  return dataset?.viewName || dataset?.tableName || "";
}

export function useTelecomActiveDataset(datasets: Dataset[], activeDatasetId: string | null) {
  const telecomDatasets = useMemo(
    () =>
      datasets
        .filter(isTelecomDataset)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [datasets],
  );

  const activeTelecomDataset = useMemo(() => {
    const active = datasets.find((dataset) => dataset.id === activeDatasetId);
    if (active && isTelecomDataset(active)) return active;
    return telecomDatasets[0] ?? null;
  }, [datasets, activeDatasetId, telecomDatasets]);

  const dashboardTableName = getDatasetViewName(activeTelecomDataset);
  const dashboardLoaded = Boolean(activeTelecomDataset && dashboardTableName);
  const dashboardFileName = activeTelecomDataset?.name || dashboardTableName || "";
  const dashboardReportDate = getDatasetReportDate(activeTelecomDataset);

  return {
    telecomDatasets,
    activeTelecomDataset,
    dashboardTableName,
    dashboardLoaded,
    dashboardFileName,
    dashboardReportDate,
  };
}
