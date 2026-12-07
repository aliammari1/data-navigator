import {
  DateOrganizeModal as CatalogDateOrganizeModal,
  type DateOrganizeModalProps as CatalogDateOrganizeModalProps,
} from "@dn/data-catalog/ui";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersActions, useFoldersStore } from "@/core/stores/folders-store";

type DateOrganizeModalProps = Pick<CatalogDateOrganizeModalProps, "open" | "onClose" | "onApplied">;

/** Host binding: feeds the single app-owned datasets/folders stores into the portable modal. */
export function DateOrganizeModal(props: DateOrganizeModalProps) {
  const datasets = useDataStore((state) => state.datasets);
  const folders = useFoldersStore((state) => state.folders);
  const datasetFolderMap = useFoldersStore((state) => state.datasetFolderMap);
  const { addFolder, moveDataset } = useFoldersActions();
  return (
    <CatalogDateOrganizeModal
      {...props}
      datasets={datasets}
      folders={folders}
      datasetFolderMap={datasetFolderMap}
      addFolder={addFolder}
      moveDataset={moveDataset}
    />
  );
}
