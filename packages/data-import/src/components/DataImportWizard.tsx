import { Button, cn } from "@dn/ui";
import * as React from "react";

export interface ImportCandidate {
  name: string;
  size: number;
  delimiter?: string;
  detectedRows?: number;
}

export interface DataImportWizardProps {
  candidate: ImportCandidate | null;
  delimiters?: string[];
  selectedDelimiter?: string;
  onSelectDelimiter?: (delim: string) => void;
  onStartImport?: () => void;
  onCancel?: () => void;
  isImporting?: boolean;
  className?: string;
}

export function DataImportWizard({
  candidate,
  delimiters = [",", ";", "\t", "|"],
  selectedDelimiter = ",",
  onSelectDelimiter,
  onStartImport,
  onCancel,
  isImporting = false,
  className,
}: DataImportWizardProps) {
  if (!candidate) {
    return (
      <div
        data-testid="import-wizard-empty"
        className={cn(
          "border-2 border-dashed border-border rounded-lg p-12 text-center text-muted-foreground",
          className,
        )}
      >
        <p className="text-sm font-medium">Drag & drop dataset files here</p>
        <p className="text-xs text-muted-foreground mt-1">Supports CSV, TSV, Parquet, and Excel</p>
      </div>
    );
  }

  return (
    <div
      data-testid="data-import-wizard"
      className={cn("border border-border rounded-lg p-6 bg-card space-y-6", className)}
    >
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h3 className="font-semibold text-sm">{candidate.name}</h3>
          <p className="text-xs text-muted-foreground">
            {candidate.size.toLocaleString()} bytes • {candidate.detectedRows ?? "Scanning..."} rows
            detected
          </p>
        </div>
        <span className="text-xs bg-muted px-2 py-1 rounded font-mono">Ready for Ingestion</span>
      </div>

      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
          Column Delimiter
        </label>
        <div className="flex gap-2">
          {delimiters.map((delim) => {
            const label =
              delim === "\t"
                ? "Tab"
                : delim === ","
                  ? "Comma (,)"
                  : delim === ";"
                    ? "Semicolon (;)"
                    : "Pipe (|)";
            const isSelected = selectedDelimiter === delim;
            return (
              <Button
                key={delim}
                type="button"
                variant={isSelected ? "default" : "outline"}
                onClick={() => onSelectDelimiter?.(delim)}
                data-testid={`delim-btn-${delim === "\t" ? "tab" : delim}`}
                className="text-xs"
              >
                {label}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-border">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            data-testid="import-cancel-btn"
            disabled={isImporting}
          >
            Cancel
          </Button>
        )}
        <Button
          type="button"
          onClick={onStartImport}
          data-testid="import-start-btn"
          disabled={isImporting}
        >
          {isImporting ? "Importing to DuckDB..." : "Start Import"}
        </Button>
      </div>
    </div>
  );
}
