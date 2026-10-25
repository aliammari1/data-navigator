import type { FlatRow, FSNode, SortKey } from "../types.js";

export function sortNodes(nodes: FSNode[], key: SortKey = "name", asc = true): FSNode[] {
  const dir = asc ? 1 : -1;
  return [...nodes].sort((a, b) => {
    // Folders always precede files
    if (a.type === "folder" && b.type !== "folder") return -1;
    if (a.type !== "folder" && b.type === "folder") return 1;

    switch (key) {
      case "name":
        return dir * a.name.localeCompare(b.name);
      case "size":
        return dir * (a.size - b.size);
      case "updated":
        return dir * (a.updatedAt.getTime() - b.updatedAt.getTime());
      case "quality":
        return dir * ((a.quality ?? 0) - (b.quality ?? 0));
      default:
        return 0;
    }
  });
}

export function flattenTree(
  nodes: FSNode[],
  expandedIds: Set<string>,
  parentId: string | null = null,
  depth = 0,
): FlatRow[] {
  const children = nodes.filter((n) => n.parentId === parentId);
  const sorted = sortNodes(children);
  const rows: FlatRow[] = [];

  for (const node of sorted) {
    const hasChildren = nodes.some((n) => n.parentId === node.id);
    const isExpanded = expandedIds.has(node.id);

    rows.push({
      node,
      depth,
      hasChildren,
      isExpanded,
    });

    if (hasChildren && isExpanded) {
      rows.push(...flattenTree(nodes, expandedIds, node.id, depth + 1));
    }
  }

  return rows;
}

export function findNodeById(nodes: FSNode[], id: string): FSNode | undefined {
  return nodes.find((n) => n.id === id);
}
