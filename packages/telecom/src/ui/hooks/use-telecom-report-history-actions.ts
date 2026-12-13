"use client";

import { toast } from "sonner";
import { getAnalyticsSnapshot } from "../../domain/analytics-sqlite-snapshot";
import { reattachCanalIcons } from "../../domain/canal-config";
import { telecomRuntimeHost } from "../host-runtime-ports";
import type { useTelecomAnalytics } from "./use-telecom-analytics";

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
  const host = telecomRuntimeHost.get();
  const { push } = host.useNavigation();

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

    host.recordActivity({
      type: "dataset_selected",
      message: `Loaded saved telecom analytics for ${cached.fileName}`,
      tableName: cached.tableName,
    });

    if (onTabChange) onTabChange("overview");
    else push("/dashboard/telecom-report/overview");
  }

  async function exportActiveDatabase() {
    if (!access.permissions.canExport) return;

    if (!activeTelecomDataset?.id) {
      toast.error("Aucun dataset actif à exporter");
      return;
    }

    await host.exportDatasetSnapshot({
      datasetId: activeTelecomDataset.id,
      defaultPath: `${dashboardFileName || activeTelecomDataset.name || activeTelecomDataset.id}.parquet`,
    });
  }

  return { loadAnalyticsFromHistory, exportActiveDatabase };
}
