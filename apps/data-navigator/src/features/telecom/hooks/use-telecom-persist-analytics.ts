"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useActivityStore } from "@/core/stores/activity-store";
import { saveAnalyticsSnapshot } from "@/features/telecom/lib/analytics-sqlite-snapshot";
import { stripCanalIconsForPersist } from "@/features/telecom/lib/canal-config";
import type * as Types from "@/features/telecom/types";

export function useTelecomPersistAnalytics({
  kpi,
  dashboardFileName,
  dashboardTableName,
  canals,
  hourly,
  statusData,
  operators,
  regions,
  rawStatuses,
  leafStats,
  refreshAnalyticsHistory,
}: {
  kpi: Types.KPISummary | null;
  dashboardFileName: string;
  dashboardTableName: string;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  rawStatuses: Types.RawStatusRow[] | undefined;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
  refreshAnalyticsHistory: () => Promise<void>;
}) {
  const addActivity = useActivityStore((state) => state.addEvent);
  const [persistingSnapshot, setPersistingSnapshot] = useState(false);

  const handlePersistAnalytics = useCallback(async () => {
    if (!kpi || !dashboardFileName || !dashboardTableName) {
      toast.error("Impossible de sauvegarder : aucun jeu de données actif");
      return;
    }

    setPersistingSnapshot(true);

    try {
      await saveAnalyticsSnapshot({
        label: dashboardFileName,
        fileName: dashboardFileName,
        tableName: dashboardTableName,
        kpi,
        canals: stripCanalIconsForPersist(canals),
        hourly,
        statusData,
        operators,
        regions,
        rawStatuses: rawStatuses ?? [],
        leafStats,
        totalTransactions: kpi.totalTransactions,
        successRate: kpi.successRate,
      });

      await refreshAnalyticsHistory();

      addActivity({
        type: "telecom_analysis_saved",
        message: `Saved telecom analytics for ${dashboardFileName}`,
        tableName: dashboardTableName,
        metadata: {
          totalTransactions: kpi.totalTransactions,
          successRate: kpi.successRate,
        },
      });

      toast("Analytics sauvegardés", {
        description: dashboardFileName,
      });
    } catch (err) {
      console.error("[telecom] handlePersistAnalytics failed:", err);
      const detail = err instanceof Error ? err.message : String(err);
      toast.error("Échec de la sauvegarde", { description: detail });
    } finally {
      setPersistingSnapshot(false);
    }
  }, [
    kpi,
    dashboardFileName,
    dashboardTableName,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    rawStatuses,
    leafStats,
    refreshAnalyticsHistory,
    addActivity,
  ]);

  return { persistingSnapshot, handlePersistAnalytics };
}
