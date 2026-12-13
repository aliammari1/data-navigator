import { CanalTab } from "@dn/telecom/ui/components/canal-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/canals")({
  component: CanalsPage,
});

function CanalsPage() {
  const report = useTelecomReportRuntime();

  if (!report.dashboardLoaded) {
    return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
  }

  return (
    <CanalTab
      getTableName={report.getTableName}
      mapping={report.mapping}
      key={report.dashboardTableName}
    />
  );
}
