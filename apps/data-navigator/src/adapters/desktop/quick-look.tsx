import { QuickLook as DesktopQuickLook, type QuickLookHost } from "@dn/desktop/quick-look";
import { useTablePreview } from "@/core/queries/duckdb";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopFiles, useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";

const host: QuickLookHost = {
  useDatasets: () => useDataStore((state) => state.datasets),
  useGetDatasetById: () => useDataStore((state) => state.getDatasetById),
  useFolders: () => useFoldersStore((state) => state.folders),
  useDatasetFolderMap: () => useFoldersStore((state) => state.datasetFolderMap),
  useDesktopFiles,
  setActiveDataset: (datasetId) => useDataStore.getState().setActiveDataset(datasetId),
  openApp: (appId, options) => {
    useDesktopStore.getState().openApp(appId, options);
  },
  useTablePreview,
};

/** Space-bar quick look bound to the dataset, folder and desktop stores. */
export function QuickLook() {
  return <DesktopQuickLook host={host} />;
}
