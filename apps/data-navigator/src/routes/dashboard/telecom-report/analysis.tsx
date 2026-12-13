import { AnalysisTab } from "@dn/telecom/ui/components/analysis-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/analysis")({
  component: AnalysisPage,
});

function AnalysisPage() {
  const report = useTelecomReportRuntime();

  if (!report.kpi) {
    return <TelecomLoadingPanel label="Chargement de l'analyse…" />;
  }

  return (
    <>
      <h2 className="sr-only">Analyse du rapport</h2>
      <AnalysisTab
        key={`${report.dashboardTableName}:${report.dateFrom}:${report.dateTo}`}
        operators={report.operators}
        regions={report.regions}
        hourly={report.hourly}
        kpi={report.kpi}
        m={report.mapping}
        fetchOperators={report.fetchOperators}
        fetchRegions={report.fetchRegions}
        fetchOperatorsForGroup={report.fetchOperatorsForGroup}
        fetchDestinationsForGroup={report.fetchDestinationsForGroup}
        fetchRegionsForGroup={report.fetchRegionsForGroup}
        fetchCanalHourlyMatrix={report.fetchCanalHourlyMatrix}
      />
    </>
  );
}
