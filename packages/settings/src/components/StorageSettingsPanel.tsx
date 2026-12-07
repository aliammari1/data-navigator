"use client";

import { formatBytes } from "@dn/core";
import { Button, cn } from "@dn/ui";
import * as React from "react";

export interface StorageSettingsPanelProps {
  usedBytes: number;
  totalBytes: number;
  onClearCache?: () => void;
  className?: string;
}

export function StorageSettingsPanel({
  usedBytes,
  totalBytes,
  onClearCache,
  className,
}: StorageSettingsPanelProps) {
  const percentage = totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0;

  return (
    <div data-testid="storage-settings-panel" className={cn("space-y-6 max-w-xl", className)}>
      <div>
        <h4 className="text-sm font-medium">Local Disk & Cache</h4>
        <p className="text-xs text-muted-foreground mb-4">
          Local DuckDB storage, cache indexes, and offline assets.
        </p>

        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span>Used: {formatBytes(usedBytes)}</span>
            <span className="text-muted-foreground">Limit: {formatBytes(totalBytes)}</span>
          </div>
          <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
            <div
              className="bg-primary h-full transition-all"
              style={{ width: `${percentage}%` }}
              data-testid="storage-progress"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-4">
        <div>
          <div className="text-sm font-medium">Purge Temporary Cache</div>
          <div className="text-xs text-muted-foreground">
            Clear transient parquet caches and thumbnail artifacts.
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onClearCache}
          data-testid="clear-cache-btn"
        >
          Clear Cache
        </Button>
      </div>
    </div>
  );
}
