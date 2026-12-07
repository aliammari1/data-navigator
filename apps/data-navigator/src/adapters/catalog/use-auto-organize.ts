import {
  type AutoOrganizeState,
  type OrganizePlan,
  useAutoOrganize as useCatalogAutoOrganize,
} from "@dn/data-catalog/ui";
import { useAI } from "@/adapters/ai/provider";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";

export type { AutoOrganizeState, OrganizePlan };

/** Host binding: app stores and the platform AI provider feed the portable auto-organize hook. */
export function useAutoOrganize() {
  const ai = useAI();
  const datasets = useDataStore((state) => state.datasets);
  const datasetFolderMap = useFoldersStore((state) => state.datasetFolderMap);
  const addFolder = useFoldersStore((state) => state.addFolder);
  const moveDataset = useFoldersStore((state) => state.moveDataset);
  const folders = useFoldersStore((state) => state.folders ?? []);
  return useCatalogAutoOrganize({
    ai,
    datasets,
    folders,
    datasetFolderMap,
    addFolder,
    moveDataset,
  });
}
