import { PeriodStudioTab } from "@dn/telecom/ui/components/period-studio-tab";
import { useTelecomReportRuntime } from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/period")({
  component: PeriodPage,
});

function PeriodPage() {
  const report = useTelecomReportRuntime();

  return (
    <PeriodStudioTab
      key={report.dashboardTableName}
      table={report.dashboardTableName}
      mapping={report.mapping}
    />
  );
}
