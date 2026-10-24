"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { StatusBadge } from "@/features/telecom/components/status-badge";
import type * as Types from "@/features/telecom/types";

export function useDataGridColumns({
  displayCols,
  m,
  statusMapping,
  onMsisdnClick,
}: {
  displayCols: string[];
  m: Types.ColumnMapping;
  statusMapping: Types.StatusMapping[];
  onMsisdnClick?: (msisdn: string) => void;
}) {
  return useMemo<ColumnDef<Types.RawRow>[]>(
    () =>
      displayCols.map((c) => ({
        id: c,
        accessorKey: c,
        header: c,
        enableSorting: true,
        cell: ({ getValue }) => {
          const v = String(getValue() ?? "");
          if (c === m.status) return <StatusBadge status={v} mapping={statusMapping} />;
          if (c === m.msisdn && onMsisdnClick && v)
            return (
              <button
                type="button"
                onClick={() => onMsisdnClick(v)}
                className="font-mono text-[11px] text-primary hover:text-primary/80 hover:underline transition-colors"
              >
                {v}
              </button>
            );
          return <span className="text-muted-foreground font-mono text-[11px]">{v}</span>;
        },
      })),
    [displayCols, m, onMsisdnClick, statusMapping],
  );
}
