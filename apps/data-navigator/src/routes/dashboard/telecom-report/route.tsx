import { TelecomReportRuntimeProvider } from "@dn/telecom/ui/components/telecom-report-runtime";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report")({
  component: TelecomReportLayout,
});

function TelecomReportLayout() {
  return (
    <div className="flex flex-col min-h-0">
      <TelecomReportRuntimeProvider>
        <Outlet />
      </TelecomReportRuntimeProvider>
    </div>
  );
}
