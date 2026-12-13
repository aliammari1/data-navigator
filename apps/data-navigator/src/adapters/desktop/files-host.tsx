import { copyTextToClipboard } from "@dn/collaboration/crdt";
import type { DesktopFilesHost } from "@dn/desktop/ui";
import {
  copyToClipboard,
  exportDatasetToCsv,
  exportDatasetToJson,
} from "@/adapters/documents/data-exporter";
import { useTablePreview } from "@/core/queries/duckdb";
import { type Dataset, useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";

/**
 * App binding of the `@dn/desktop` file-surface port: the catalog (folders and exports) lives in
 * the app folders store, restored datasets go back to the data store, and clipboard copy uses the
 * collaboration helper that already handles non-secure contexts.
 */
export const desktopFilesHost: DesktopFilesHost = {
  useFolders: () => useFoldersStore((state) => state.folders),
  useCatalogExports: () => useFoldersStore((state) => state.catalogExports),
  useDatasetFolderMap: () => useFoldersStore((state) => state.datasetFolderMap),
  useDatasets: () => useDataStore((state) => state.datasets),
  useTablePreview,
  addFolder: (folder) => useFoldersStore.getState().addFolder(folder),
  removeFolder: (id) => useFoldersStore.getState().removeFolder(id),
  renameFolder: (id, name) => useFoldersStore.getState().renameFolder(id, name),
  moveFolder: (id, parentId) => useFoldersStore.getState().moveFolder(id, parentId),
  moveDataset: (datasetId, folderId) => useFoldersStore.getState().moveDataset(datasetId, folderId),
  setActiveDataset: (id) => useDataStore.getState().setActiveDataset(id),
  removeDataset: (id) => useDataStore.getState().removeDataset(id),
  renameDataset: (id, name) => useDataStore.getState().updateDataset(id, { name }),
  exportDatasetToCsv,
  exportDatasetToJson,
  copyToClipboard: async (text) => {
    await copyToClipboard(text);
  },
  removeCatalogExport: (id) => useFoldersStore.getState().removeCatalogExport(id),
  restoreDataset: (payload) => {
    const dataset = payload as Dataset | undefined;
    if (!dataset?.id || !dataset.tableName || !Array.isArray(dataset.columns)) {
      return false;
    }
    useDataStore.getState().upsertDataset(dataset);
    return true;
  },
  copyText: copyTextToClipboard,
};
