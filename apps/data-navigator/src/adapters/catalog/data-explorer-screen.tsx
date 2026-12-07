import { DataExplorerScreen } from "@dn/data-catalog/ui";
import { exportDatasetToCsv } from "@/adapters/documents/data-exporter";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";

const ports = {
  runReadOnlyQuery,
  openApp: (appId: string, options?: { props?: Record<string, unknown> }) => {
    useDesktopStore.getState().openApp(appId, options);
  },
  exportDatasetToCsv,
};

/** Desktop data explorer bound to the dataset store, DuckDB query bridge and window manager. */
export default function BoundDataExplorerScreen({
  initialDatasetId,
}: {
  initialDatasetId?: string;
}) {
  const datasets = useDataStore((state) => state.datasets);
  const activeDatasetId = useDataStore((state) => state.activeDatasetId);
  return (
    <DataExplorerScreen
      initialDatasetId={initialDatasetId}
      ports={{ ...ports, datasets, activeDatasetId }}
    />
  );
}
