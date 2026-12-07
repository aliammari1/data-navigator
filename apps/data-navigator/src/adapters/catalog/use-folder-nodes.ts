import type { FSNode } from "@dn/data-catalog";
import { useFolderNodes as useCatalogFolderNodes } from "@dn/data-catalog/ui";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";

/**
 * Host binding: reads the single app-owned datasets/folders stores and feeds
 * the portable `@dn/data-catalog/ui` node builder. No state is duplicated.
 */
export function useFolderNodes(): FSNode[] {
  const datasets = useDataStore((s) => s.datasets);
  const folders = useFoldersStore((s) => s.folders);
  const datasetFolderMap = useFoldersStore((s) => s.datasetFolderMap);
  const starredDatasets = useFoldersStore((s) => s.starredDatasets);
  const catalogExports = useFoldersStore((s) => s.catalogExports);
  return useCatalogFolderNodes({
    datasets,
    folders,
    datasetFolderMap,
    starredDatasets,
    catalogExports,
  });
}
