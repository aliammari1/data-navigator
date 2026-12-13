import { OverviewTab } from "@dn/telecom/ui/components/overview-tab";
import { useTelecomReportRuntime } from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/overview")({
  component: OverviewPage,
});

function OverviewPage() {
  const report = useTelecomReportRuntime();

  return (
    <OverviewTab
      key={`${report.dashboardTableName}:${report.dateFrom}:${report.dateTo}`}
      kpi={report.overviewKpi}
      canals={report.overviewCanals}
      hourly={report.overviewHourly}
      statusData={report.overviewStatusData}
      m={report.mapping}
      selectedKpis={report.selectedKpis}
      toggleKpi={report.toggleKpi}
      selectedOverviewSections={report.selectedOverviewSections}
      toggleOverviewSection={report.toggleOverviewSection}
      fetchDailyTrend={
        report.sharedOverviewMode ? async () => [] : () => report.fetchDailyTrend(report.mapping)
      }
      leafStats={report.overviewLeafStats}
    />
  );
}
