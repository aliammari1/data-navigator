import { cn } from "@dn/ui";
import * as React from "react";
import type { FSNode } from "../types.js";

export interface DatasetPreviewPanelProps {
  node: FSNode | null;
  columns?: Array<{ name: string; type: string }>;
  rows?: Array<Record<string, unknown>>;
  onClose?: () => void;
  className?: string;
}

export function DatasetPreviewPanel({
  node,
  columns = [],
  rows = [],
  onClose,
  className,
}: DatasetPreviewPanelProps) {
  if (!node) {
    return (
      <div
        data-testid="preview-empty"
        className={cn("p-6 text-center text-muted-foreground", className)}
      >
        Select a dataset to preview its contents.
      </div>
    );
  }

  return (
    <div
      data-testid="dataset-preview-panel"
      className={cn("flex flex-col h-full border-l border-border bg-card", className)}
    >
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div>
          <h3 className="font-semibold text-sm truncate">{node.name}</h3>
          <p className="text-xs text-muted-foreground">
            {node.type.toUpperCase()} • {node.size.toLocaleString()} bytes
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            data-testid="preview-close-btn"
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground p-1"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex-1 overflow-auto p-4">
        {columns.length > 0 ? (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                {columns.map((c) => (
                  <th key={c.name} className="p-2 font-medium">
                    {c.name} <span className="text-muted-foreground font-normal">({c.type})</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={idx} className="border-b border-border/50 hover:bg-muted/20">
                  {columns.map((c) => (
                    <td key={c.name} className="p-2 truncate max-w-[200px]">
                      {String(row[c.name] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="text-xs text-muted-foreground italic">No column metadata available.</div>
        )}
      </div>
    </div>
  );
}
