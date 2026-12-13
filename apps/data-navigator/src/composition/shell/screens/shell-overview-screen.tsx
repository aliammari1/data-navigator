import { ShellOverviewScreen as PackageShellOverviewScreen } from "@dn/desktop/shell-overview";
import { type ShellOverviewHost, ShellOverviewProvider } from "@dn/desktop/ui";
import { deleteLocalDataset, listLocalDatasets } from "@/adapters/duckdb/duckdb-fs";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { getStorageInfo } from "@/adapters/storage";
import { useEngineInfo } from "@/composition/shell/shell/use-engine-info";
import { useLanStatus } from "@/composition/shell/shell/use-lan-status";
import { useModelStatus } from "@/composition/shell/shell/use-model-status";
import { useActivityStore } from "@/core/stores/activity-store";
import { useDataStore } from "@/core/stores/data-store";
import { useShellStore } from "@/core/stores/shell-store";

/**
 * App binding of the `@dn/desktop` shell overview port: engine, model and LAN probes, storage
 * quota, the DuckDB Parquet cache and the persisted app stores.
 */
const shellOverviewHost: ShellOverviewHost = {
  useEngineInfo,
  useModelStatus,
  useLanStatus,
  useOnline: () => useRuntimeMode((state) => state.mode === "online"),
  useDatasetCount: () => useDataStore((state) => state.datasets.length),
  useActivityCount: () => useActivityStore((state) => state.events.length),
  useSidebarCollapsed: () => useShellStore((state) => state.sidebarCollapsed),
  getStorageInfo,
  listCachedDatasets: listLocalDatasets,
  deleteCachedDataset: deleteLocalDataset,
};

export function ShellOverviewScreen() {
  return (
    <ShellOverviewProvider host={shellOverviewHost}>
      <PackageShellOverviewScreen />
    </ShellOverviewProvider>
  );
}
