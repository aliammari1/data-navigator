"use client";

import { type MutableRefObject, useEffect } from "react";
import { useSetActiveDataset } from "@/core/queries/datasets";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import type { Dataset } from "@/core/stores/data-store";
import { useDataStore } from "@/core/stores/data-store";
import { migrateLegacyDexieAnalyticsSnapshots } from "@/features/telecom/lib/analytics-snapshot-legacy-migration";
import { getDatasetReportDate } from "@/features/telecom/lib/telecom-dataset";
import { inferColumnMapping, useTelecomStore } from "@/features/telecom/store";
import type * as Types from "@/features/telecom/types";
import { listRegisteredDatasets } from "@/platform/duckdb/duckdb";

export function useTelecomReportLegacyMigration(refreshAnalyticsHistory: () => Promise<void>) {
  useEffect(() => {
    let cancelled = false;
    void migrateLegacyDexieAnalyticsSnapshots().then(({ migrated }) => {
      if (!cancelled && migrated > 0) void refreshAnalyticsHistory();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshAnalyticsHistory]);
}

export function useTelecomDuckDbCatalogSync() {
  const replaceDatasetsFromCatalog = useDataStore((state) => state.replaceDatasetsFromCatalog);

  useEffect(() => {
    let cancelled = false;

    async function syncDuckDBCatalog() {
      try {
        const catalog = await listRegisteredDatasets();
        if (!cancelled) replaceDatasetsFromCatalog(catalog);
      } catch {
        // DuckDB may not be ready during first render.
      }
    }

    syncDuckDBCatalog();
    return () => {
      cancelled = true;
    };
  }, [replaceDatasetsFromCatalog]);
}

export function useTelecomActiveDatasetSession({
  activeTelecomDataset,
  dashboardTableName,
  dashboardFileName,
  dashboardReportDate,
  activeDatasetId,
  windowDatasetId,
  fileNameRef,
  firstLoad,
  lastLoadedDatasetIdRef,
  setMapping,
}: {
  activeTelecomDataset: Dataset | null | undefined;
  dashboardTableName: string;
  dashboardFileName: string;
  dashboardReportDate: string;
  activeDatasetId: string | null;
  windowDatasetId?: string;
  fileNameRef: MutableRefObject<string>;
  firstLoad: MutableRefObject<boolean>;
  lastLoadedDatasetIdRef: MutableRefObject<string | null>;
  setMapping: React.Dispatch<React.SetStateAction<Types.ColumnMapping>>;
}) {
  const setActiveDatasetMutation = useSetActiveDataset();
  const setTelecomSession = useTelecomSessionStore((state) => state.setSession);
  const setAppContext = useAppContextStore((state) => state.setContext);

  useEffect(() => {
    if (!activeTelecomDataset || !dashboardTableName) return;
    if (lastLoadedDatasetIdRef.current === activeTelecomDataset.id) return;
    lastLoadedDatasetIdRef.current = activeTelecomDataset.id;

    if (!windowDatasetId && activeDatasetId !== activeTelecomDataset.id) {
      setActiveDatasetMutation.mutate(activeTelecomDataset.id);
    }

    fileNameRef.current = activeTelecomDataset.name;
    firstLoad.current = true;

    const datasetCols = activeTelecomDataset.columns?.map((c) => c.name) ?? [];
    if (datasetCols.length > 0) {
      setMapping(inferColumnMapping(datasetCols));
    }

    setTelecomSession({
      tableName: dashboardTableName,
      fileName: activeTelecomDataset.name,
      reportDate: getDatasetReportDate(activeTelecomDataset),
    });
  }, [
    activeDatasetId,
    windowDatasetId,
    activeTelecomDataset,
    dashboardTableName,
    setActiveDatasetMutation,
    setTelecomSession,
    setMapping,
    fileNameRef,
    firstLoad,
    lastLoadedDatasetIdRef,
  ]);

  useEffect(() => {
    fileNameRef.current = dashboardFileName;
  }, [dashboardFileName, fileNameRef]);

  useEffect(() => {
    setTelecomSession({
      tableName: dashboardTableName,
      fileName: dashboardFileName,
      reportDate: dashboardReportDate,
    });

    useTelecomStore.getState().setFileName(dashboardFileName);
    useTelecomStore.getState().setReportDate(dashboardReportDate);

    setAppContext({
      activeDomain: "telecom",
      activeDatasetId: activeTelecomDataset?.id ?? activeDatasetId ?? null,
      activeTableName: dashboardTableName || null,
    });
  }, [
    dashboardTableName,
    dashboardFileName,
    dashboardReportDate,
    activeDatasetId,
    activeTelecomDataset?.id,
    setAppContext,
    setTelecomSession,
  ]);
}

export function useTelecomTableNameRef(
  tableNameRef: MutableRefObject<string>,
  dashboardTableName: string,
) {
  useEffect(() => {
    tableNameRef.current = dashboardTableName;
  }, [dashboardTableName, tableNameRef]);
}
