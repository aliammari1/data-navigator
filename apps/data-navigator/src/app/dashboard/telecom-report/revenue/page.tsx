"use client";

import { RevenueTab } from "@/features/telecom/components/revenue-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@/features/telecom/components/telecom-report-runtime";

export default function RevenuePage() {
  const report = useTelecomReportRuntime();

  if (!report.dashboardLoaded && !report.sharedOverviewMode) {
    return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
  }

  return (
    <RevenueTab
      getTableName={report.getTableName}
      mapping={report.mapping}
      dateFrom={report.replayDate ?? ""}
      dateTo={report.replayDate ?? ""}
      key={report.dashboardTableName}
    />
  );
}
