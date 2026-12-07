"use client";

import { useMemo } from "react";
import { getDatasetReportDate, isTelecomDataset } from "../../domain/telecom-dataset";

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

export interface TelecomActiveDatasetCandidate {
  id: string;
  name: string;
  tags: string[];
  columns: Array<{ name: string }>;
  updatedAt: string | number | Date;
  tableName?: string;
  viewName?: string;
}

export function useTelecomActiveDataset<T extends TelecomActiveDatasetCandidate>(
  datasets: T[],
  activeDatasetId: string | null,
) {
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
