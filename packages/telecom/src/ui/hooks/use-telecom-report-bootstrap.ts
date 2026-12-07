"use client";

import { type MutableRefObject, useEffect } from "react";
import { migrateLegacyDexieAnalyticsSnapshots } from "../../domain/analytics-snapshot-legacy-migration";
import { inferColumnMapping } from "../../domain/session-store";
import { getDatasetReportDate } from "../../domain/telecom-dataset";
import type * as Types from "../../domain/types";
import { type TelecomHostDataset, telecomRuntimeHost } from "../host-runtime-ports";
import { telecomSessionStoreHost } from "../host-shell-ports";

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
  activeTelecomDataset: TelecomHostDataset | null | undefined;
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
  const host = telecomRuntimeHost.get();
  const setActiveDataset = host.useSetActiveDataset();
  const { setSession: setTelecomSession, setContext: setAppContext } = host.useSyncSession();

  useEffect(() => {
    if (!activeTelecomDataset || !dashboardTableName) return;
    if (lastLoadedDatasetIdRef.current === activeTelecomDataset.id) return;
    lastLoadedDatasetIdRef.current = activeTelecomDataset.id;

    if (!windowDatasetId && activeDatasetId !== activeTelecomDataset.id) {
      setActiveDataset(activeTelecomDataset.id);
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
    setActiveDataset,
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

    telecomSessionStoreHost.get().getState().setFileName(dashboardFileName);
    telecomSessionStoreHost.get().getState().setReportDate(dashboardReportDate);

    setAppContext({
      datasetId: activeTelecomDataset?.id ?? activeDatasetId ?? null,
      tableName: dashboardTableName || null,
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
