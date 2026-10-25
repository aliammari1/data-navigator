import { cn } from "@dn/ui";
import * as React from "react";
import type { FlatRow, FSNode } from "../types.js";

export interface FolderTreeViewProps {
  rows: FlatRow[];
  selectedId: string | null;
  onSelect: (node: FSNode) => void;
  onToggleExpand: (folderId: string) => void;
  className?: string;
}

export function FolderTreeView({
  rows,
  selectedId,
  onSelect,
  onToggleExpand,
  className,
}: FolderTreeViewProps) {
  return (
    <div
      data-testid="folder-tree-view"
      className={cn("flex flex-col space-y-0.5 text-sm", className)}
    >
      {rows.map(({ node, depth, hasChildren, isExpanded }) => {
        const isSelected = node.id === selectedId;
        return (
          <div
            key={node.id}
            data-testid={`tree-node-${node.id}`}
            style={{ paddingLeft: `${depth * 16 + 8}px` }}
            onClick={() => onSelect(node)}
            className={cn(
              "flex items-center space-x-2 py-1.5 pr-2 rounded cursor-pointer transition-colors",
              isSelected
                ? "bg-accent text-accent-foreground font-semibold"
                : "hover:bg-muted/50 text-muted-foreground hover:text-foreground",
            )}
          >
            {hasChildren ? (
              <button
                type="button"
                data-testid={`toggle-${node.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(node.id);
                }}
                className="w-4 h-4 text-xs font-mono text-center flex items-center justify-center hover:bg-muted rounded"
              >
                {isExpanded ? "▼" : "▶"}
              </button>
            ) : (
              <span className="w-4 h-4 inline-block" />
            )}
            <span className="truncate">{node.name}</span>
          </div>
        );
      })}
    </div>
  );
}
