import { createFileRoute } from "@tanstack/react-router";
import { ShellOverviewScreen } from "@/composition/shell/screens/shell-overview-screen";

export const Route = createFileRoute("/dashboard/dashboard-shell")({
  component: Page,
});

/**
 * Shell overview / diagnostics route.
 *
 * Renders the live offline-first runtime status (engine, local model, LAN,
 * storage, persisted layout) owned by the dashboard-shell feature.
 */
function Page() {
  return <ShellOverviewScreen />;
}
