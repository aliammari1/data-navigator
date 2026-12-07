import { RawDataTab } from "@dn/telecom/ui/components/raw-data-tab";
import { useTelecomReportRuntime } from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/grid")({
  component: GridPage,
});

function GridPage() {
  const report = useTelecomReportRuntime();

  return (
    <RawDataTab
      key={`${report.dashboardTableName}:${report.dateFrom}:${report.dateTo}`}
      m={report.mapping}
      operators={report.operators}
      regions={report.regions}
      statusMapping={report.statusMapping}
      tableName={report.dashboardTableName}
      fetchFiltered={report.fetchFiltered}
      fetchFilteredCount={report.fetchFilteredCount}
      fetchFilteredPage={report.fetchFilteredPage}
      fetchCustomerProfile={report.fetchCustomerProfile}
    />
  );
}
