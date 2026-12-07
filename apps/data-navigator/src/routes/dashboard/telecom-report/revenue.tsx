import { RevenueTab } from "@dn/telecom/ui/components/revenue-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/revenue")({
  component: RevenuePage,
});

function RevenuePage() {
  const report = useTelecomReportRuntime();

  if (!report.dashboardLoaded && !report.sharedOverviewMode) {
    return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
  }

  return (
    <RevenueTab
      getTableName={report.getTableName}
      mapping={report.mapping}
      dateFrom={report.dateFrom}
      dateTo={report.dateTo}
      key={report.dashboardTableName}
    />
  );
}
