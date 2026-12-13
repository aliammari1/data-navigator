import { useMemo } from "react";
import { type BuildFolderNodesInput, buildFolderNodes } from "../../model/nodes.js";
import type { FSNode } from "../../types.js";

/**
 * Memoized flat `FSNode[]` for the catalog. The host supplies datasets,
 * folders, folder map, starred ids and exports from its own stores.
 */
export function useFolderNodes({
  datasets,
  folders,
  datasetFolderMap,
  starredDatasets,
  catalogExports,
}: BuildFolderNodesInput): FSNode[] {
  return useMemo(
    () =>
      buildFolderNodes({ datasets, folders, datasetFolderMap, starredDatasets, catalogExports }),
    [datasets, folders, datasetFolderMap, starredDatasets, catalogExports],
  );
}
