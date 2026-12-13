import { ConfigTab } from "@dn/telecom/ui/components/config-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/config")({
  component: ConfigPage,
});

function ConfigPage() {
  const report = useTelecomReportRuntime();

  if (!report.kpi) {
    return <TelecomLoadingPanel label="Chargement de la configuration…" />;
  }

  return (
    <div className="space-y-4">
      <ConfigTab
        m={report.mapping}
        rawStatuses={report.rawStatuses}
        statusMapping={report.statusMapping}
        onStatusMappingChange={report.setStatusMapping}
        tableName={report.dashboardTableName}
      />
    </div>
  );
}
