"use client";

import { RevenueTab } from "@/features/telecom/components/revenue-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@/features/telecom/components/telecom-report-runtime";

export default function RevenuePage() {
  const report = useTelecomReportRuntime();

  if (!report.dashboardLoaded) {
    return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
  }

  return (
    <RevenueTab
      getTableName={report.getTableName}
      mapping={report.mapping}
      canals={report.canals}
      key={report.dashboardTableName}
    />
  );
}
