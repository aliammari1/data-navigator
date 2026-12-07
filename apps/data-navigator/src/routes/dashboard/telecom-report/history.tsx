import { AnalyticsHistoryTab } from "@dn/telecom/ui/components/analytics-history-tab";
import { useTelecomReportRuntime } from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/dashboard/telecom-report/history")({
  component: HistoryPage,
});

function HistoryPage() {
  const report = useTelecomReportRuntime();
  const refreshAnalyticsHistory = report.refreshAnalyticsHistory;

  useEffect(() => {
    void refreshAnalyticsHistory();
  }, [refreshAnalyticsHistory]);

  return (
    <AnalyticsHistoryTab
      entries={report.analyticsHistory}
      onRefresh={report.refreshAnalyticsHistory}
      onLoad={report.loadAnalyticsFromHistory}
      onExportDatabase={report.exportActiveDatabase}
    />
  );
}
