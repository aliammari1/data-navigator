import type { CatalogExport, CatalogFolder, FSNode, NodeType } from "../types.js";

export const ROOT_FOLDER_ID = "root";

export interface FolderNodeDatasetInput {
  id: string;
  name: string;
  format: string;
  sizeBytes: number;
  rowCount: number;
  colCount: number;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  qualityScore: number;
  description?: string;
}

export interface BuildFolderNodesInput {
  datasets: FolderNodeDatasetInput[];
  folders: CatalogFolder[];
  datasetFolderMap: Record<string, string | null>;
  starredDatasets: string[];
  catalogExports: CatalogExport[];
}

/**
 * Pure builder producing the flat `FSNode[]` for the catalog from persisted
 * folder/dataset/export state: a synthetic root, deduplicated catalog folders,
 * live datasets, and managed exports.
 */
export function buildFolderNodes({
  datasets,
  folders,
  datasetFolderMap,
  starredDatasets,
  catalogExports,
}: BuildFolderNodesInput): FSNode[] {
  const root: FSNode = {
    id: ROOT_FOLDER_ID,
    name: "Mes jeux de données",
    type: "folder",
    parentId: null,
    size: 0,
    createdAt: new Date(0),
    updatedAt: new Date(),
    tags: [],
    starred: false,
    color: "#1E40AF",
  };

  const seenFolderIds = new Set<string>();
  const folderNodes: FSNode[] = folders
    .filter((f) => {
      if (!f.id || seenFolderIds.has(f.id)) return false;
      seenFolderIds.add(f.id);
      return true;
    })
    .map((f) => ({
      id: f.id,
      name: f.name,
      type: "folder" as NodeType,
      parentId: f.parentId ?? ROOT_FOLDER_ID,
      size: 0,
      createdAt: new Date(f.createdAt),
      updatedAt: new Date(f.createdAt),
      tags: [],
      starred: f.starred,
      color: f.color,
    }));

  const starredSet = new Set(starredDatasets);
  const fileNodes: FSNode[] = datasets.map((ds) => ({
    id: ds.id,
    name: ds.name,
    type: ds.format as NodeType,
    parentId: datasetFolderMap[ds.id] ?? ROOT_FOLDER_ID,
    size: ds.sizeBytes,
    rowCount: ds.rowCount,
    colCount: ds.colCount,
    createdAt: new Date(ds.createdAt),
    updatedAt: new Date(ds.updatedAt),
    tags: ds.tags,
    starred: starredSet.has(ds.id),
    quality: ds.qualityScore / 100,
    description: ds.description,
  }));

  const exportNodes: FSNode[] = catalogExports.map((file) => ({
    id: file.id,
    name: file.name,
    type: file.kind,
    parentId: datasetFolderMap[file.id] ?? ROOT_FOLDER_ID,
    size: file.size,
    createdAt: new Date(file.createdAt),
    updatedAt: new Date(file.createdAt),
    tags: [],
    starred: starredSet.has(file.id),
    localPath: file.path,
  }));

  return [root, ...folderNodes, ...fileNodes, ...exportNodes];
}
