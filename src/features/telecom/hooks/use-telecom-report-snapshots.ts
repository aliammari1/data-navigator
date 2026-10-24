"use client";

import { useEffect, useRef, useState } from "react";
import {
  loadAnalyticsSnapshotFromSQLite,
  type SQLiteAnalyticsSnapshot,
  saveAnalyticsSnapshotToSQLite,
} from "@/features/telecom/lib/analytics-sqlite-snapshot";
import { reattachCanalIcons, stripCanalIconsForPersist } from "@/features/telecom/lib/canal-config";
import { publishTelecomReportContext } from "@/features/telecom/lib/moudir-report-context";
import type * as Types from "@/features/telecom/types";

type AnalyticsController = {
  setKpi: (kpi: Types.KPISummary) => void;
  setCanals: (canals: Types.CanalSummary[]) => void;
  setHourly: (hourly: Types.HourlyRow[]) => void;
  setStatusData: (statusData: Types.StatusRow[]) => void;
  setOperators: (operators: Types.OperatorRow[]) => void;
  setRegions: (regions: Types.RegionRow[]) => void;
  setRawStatuses: (rawStatuses: Types.RawStatusRow[]) => void;
  setLeafStats: (leafStats: Record<string, Types.DeepHierarchyLeafStats>) => void;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
};

export function useTelecomReportSnapshots({
  dashboardLoaded,
  dashboardTableName,
  dashboardFileName,
  analyticsIsFetching,
  kpi,
  canals,
  hourly,
  statusData,
  operators,
  regions,
  rawStatuses,
  analytics,
}: {
  dashboardLoaded: boolean;
  dashboardTableName: string;
  dashboardFileName: string;
  analyticsIsFetching: boolean;
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  rawStatuses: Types.RawStatusRow[] | undefined;
  analytics: AnalyticsController;
}) {
  const snapshotLoadedForRef = useRef("");
  const lastAutoSavedRef = useRef<string | null>(null);
  const [snapshotedAt, setSnapshotedAt] = useState<number | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset snapshot state when active table changes
  useEffect(() => {
    snapshotLoadedForRef.current = "";
    setSnapshotedAt(null);
  }, [dashboardTableName]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: analytics setters are stable callbacks
  useEffect(() => {
    if (!dashboardLoaded || analyticsIsFetching || kpi !== null || !dashboardTableName) return;
    if (snapshotLoadedForRef.current === dashboardTableName) return;
    snapshotLoadedForRef.current = dashboardTableName;

    let cancelled = false;
    void loadAnalyticsSnapshotFromSQLite(dashboardTableName).then((snapshot) => {
      if (cancelled || !snapshot?.kpi) return;
      analytics.setKpi(snapshot.kpi as Types.KPISummary);
      analytics.setCanals(reattachCanalIcons(snapshot.canals));
      analytics.setHourly(snapshot.hourly as Types.HourlyRow[]);
      analytics.setStatusData(snapshot.statusData as Types.StatusRow[]);
      analytics.setOperators(snapshot.operators as Types.OperatorRow[]);
      analytics.setRegions(snapshot.regions as Types.RegionRow[]);
      analytics.setRawStatuses((snapshot.rawStatuses ?? []) as Types.RawStatusRow[]);
      if (snapshot.leafStats) {
        analytics.setLeafStats(snapshot.leafStats);
      }
      setSnapshotedAt(snapshot.computedAt);
    });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, analyticsIsFetching, kpi, dashboardTableName]);

  useEffect(() => {
    if (!kpi || !dashboardTableName || analyticsIsFetching) return;
    const payload: SQLiteAnalyticsSnapshot = {
      tableName: dashboardTableName,
      fileName: dashboardFileName,
      kpi,
      canals: stripCanalIconsForPersist(canals),
      hourly,
      statusData,
      operators,
      regions,
      rawStatuses: rawStatuses ?? [],
      leafStats: analytics.leafStats,
      computedAt: Date.now(),
    };
    const saveKey = JSON.stringify({ ...payload, computedAt: 0 });
    if (lastAutoSavedRef.current === saveKey) return;
    lastAutoSavedRef.current = saveKey;
    setSnapshotedAt(null);
    publishTelecomReportContext(payload);
    void saveAnalyticsSnapshotToSQLite(payload).catch((err) => {
      console.error("[telecom] auto-save snapshot failed:", err);
    });
  }, [
    kpi,
    dashboardTableName,
    analyticsIsFetching,
    dashboardFileName,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    rawStatuses,
    analytics.leafStats,
  ]);

  return { snapshotedAt };
}
