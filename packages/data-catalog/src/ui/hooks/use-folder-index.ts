import { useMemo } from "react";
import { buildFolderIndex, type FolderIndex } from "../../model/tree.js";
import type { FSNode } from "../../types.js";

export function useFolderIndex(nodes: FSNode[]): FolderIndex {
  return useMemo(() => buildFolderIndex(nodes), [nodes]);
}
