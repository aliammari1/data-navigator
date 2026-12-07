import { ChartBuilderScreen } from "@dn/visualization/ui";
import { askMoudirInDesktop } from "@/adapters/desktop/ask-moudir";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";

const ports = {
  runReadOnlyQuery,
  openApp: (appId: string, options?: { props?: Record<string, unknown> }) => {
    useDesktopStore.getState().openApp(appId, options);
  },
  askMoudir: (prompt: string) => askMoudirInDesktop(prompt),
};

/** Desktop chart builder bound to the dataset store, DuckDB query bridge and window manager. */
export default function BoundChartBuilderScreen({
  initialDatasetId,
}: {
  initialDatasetId?: string;
}) {
  const datasets = useDataStore((state) => state.datasets);
  const activeDatasetId = useDataStore((state) => state.activeDatasetId);
  const saveChart = useDataStore((state) => state.saveChart);
  return (
    <ChartBuilderScreen
      initialDatasetId={initialDatasetId}
      ports={{ ...ports, datasets, activeDatasetId, saveChart }}
    />
  );
}
