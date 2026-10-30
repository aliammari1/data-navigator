import { Button, cn } from "@dn/ui";
import * as React from "react";

export interface RejectedRow {
  line: number;
  reason: string;
  raw: string;
}

export interface RejectRowsModalProps {
  isOpen: boolean;
  rejectedRows: RejectedRow[];
  onClose: () => void;
  className?: string;
}

export function RejectRowsModal({
  isOpen,
  rejectedRows,
  onClose,
  className,
}: RejectRowsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="reject-rows-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        className={cn(
          "bg-background border border-border rounded-lg shadow-lg w-full max-w-2xl max-h-[80vh] flex flex-col",
          className,
        )}
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <h3 className="font-semibold text-sm text-destructive">
              Rejected Rows ({rejectedRows.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              These records failed type coercion or column count boundaries.
            </p>
          </div>
          <button
            type="button"
            data-testid="reject-close-x"
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-2">
          {rejectedRows.length === 0 ? (
            <div className="text-xs text-muted-foreground italic text-center py-4">
              No rejected rows. All records ingested cleanly.
            </div>
          ) : (
            <div className="divide-y divide-border border border-border rounded text-xs font-mono">
              {rejectedRows.map((item, idx) => (
                <div key={idx} className="p-2 space-y-1 bg-card">
                  <div className="flex justify-between text-muted-foreground">
                    <span className="font-bold text-destructive">Line {item.line}</span>
                    <span>{item.reason}</span>
                  </div>
                  <div className="truncate text-foreground/80 bg-muted/40 p-1 rounded">
                    {item.raw}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-border flex justify-end">
          <Button type="button" onClick={onClose} data-testid="reject-close-btn">
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
