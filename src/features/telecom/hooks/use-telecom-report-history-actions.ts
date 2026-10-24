"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useActivityStore } from "@/core/stores/activity-store";
import type { useTelecomAnalytics } from "@/features/telecom/hooks/use-telecom-analytics";
import { getAnalyticsSnapshot } from "@/features/telecom/lib/analytics-sqlite-snapshot";
import { reattachCanalIcons } from "@/features/telecom/lib/canal-config";
import { exportDatasetSnapshotFile } from "@/platform/duckdb/duckdb-fs";
export function useTelecomReportHistoryActions({
  analytics,
  dashboardTableName,
  dashboardFileName,
  access,
  activeTelecomDataset,
  onTabChange,
}: {
  analytics: ReturnType<typeof useTelecomAnalytics>;
  dashboardTableName: string;
  dashboardFileName: string;
  access: { permissions: { canExport: boolean } };
  activeTelecomDataset: { id: string; name?: string } | null | undefined;
  onTabChange?: (seg: string) => void;
}) {
  const router = useRouter();
  const addActivity = useActivityStore((state) => state.addEvent);

  async function loadAnalyticsFromHistory(id: number) {
    const cached = await getAnalyticsSnapshot(id);
    if (!cached) return;

    analytics.setKpi(cached.kpi);
    analytics.setCanals(reattachCanalIcons(cached.canals));
    analytics.setHourly(cached.hourly);
    analytics.setStatusData(cached.statusData);
    analytics.setOperators(cached.operators);
    analytics.setRegions(cached.regions);
    analytics.setRawStatuses(cached.rawStatuses);
    if (cached.leafStats) {
      analytics.setLeafStats(cached.leafStats);
    }

    addActivity({
      type: "dataset_selected",
      message: `Loaded saved telecom analytics for ${cached.fileName}`,
      tableName: cached.tableName,
    });

    if (onTabChange) onTabChange("overview");
    else router.push("/dashboard/telecom-report/overview");
  }

  async function exportActiveDatabase() {
    if (!access.permissions.canExport) return;

    if (!activeTelecomDataset?.id) {
      toast.error("Aucun dataset actif à exporter");
      return;
    }

    await exportDatasetSnapshotFile({
      datasetId: activeTelecomDataset.id,
      defaultPath: `${dashboardFileName || activeTelecomDataset.name || activeTelecomDataset.id}.parquet`,
    });
  }

  return { loadAnalyticsFromHistory, exportActiveDatabase };
}
