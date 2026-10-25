import { Button, cn } from "@dn/ui";
import * as React from "react";
import type { FSNode } from "../types.js";

export interface CatalogExplorerViewProps {
  nodes: FSNode[];
  selectedId: string | null;
  onSelect: (node: FSNode) => void;
  onOpen?: (node: FSNode) => void;
  viewMode?: "grid" | "list";
  className?: string;
}

export function CatalogExplorerView({
  nodes,
  selectedId,
  onSelect,
  onOpen,
  viewMode = "grid",
  className,
}: CatalogExplorerViewProps) {
  if (nodes.length === 0) {
    return (
      <div
        data-testid="catalog-empty"
        className={cn("p-8 text-center text-muted-foreground", className)}
      >
        No datasets or files in this folder.
      </div>
    );
  }

  return (
    <div
      data-testid="catalog-explorer-view"
      className={cn(
        viewMode === "grid"
          ? "grid grid-cols-2 md:grid-cols-4 gap-3 p-4"
          : "flex flex-col divide-y divide-border",
        className,
      )}
    >
      {nodes.map((node) => {
        const isSelected = node.id === selectedId;
        return (
          <div
            key={node.id}
            data-testid={`catalog-node-${node.id}`}
            onClick={() => onSelect(node)}
            onDoubleClick={() => onOpen?.(node)}
            className={cn(
              "cursor-pointer select-none rounded border transition-colors p-3",
              isSelected
                ? "bg-accent text-accent-foreground border-primary"
                : "hover:bg-muted/50 border-border",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium truncate text-sm">{node.name}</span>
              <span className="text-xs uppercase text-muted-foreground">{node.type}</span>
            </div>
            {node.rowCount != null && (
              <div className="mt-1 text-xs text-muted-foreground">
                {node.rowCount.toLocaleString()} rows
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
