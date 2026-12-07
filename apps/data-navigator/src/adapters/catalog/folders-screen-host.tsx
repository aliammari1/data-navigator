import { CatalogDragProvider, FoldersScreen as CatalogFoldersScreen } from "@dn/data-catalog/ui";
import { serializeDrag } from "@dn/desktop/dnd";
import { useCatalogHost } from "./use-catalog-host";

interface FoldersScreenProps {
  /** Open directly inside this folder id (desktop "reveal in catalog"). */
  initialFolderId?: string | null;
}

/** Host binding: wires app stores, services, and the desktop drag serializer into the portable catalog screen. */
export default function FoldersScreen({ initialFolderId = null }: FoldersScreenProps = {}) {
  const host = useCatalogHost();
  return (
    <CatalogDragProvider serialize={serializeDrag}>
      <CatalogFoldersScreen host={host} initialFolderId={initialFolderId} />
    </CatalogDragProvider>
  );
}
