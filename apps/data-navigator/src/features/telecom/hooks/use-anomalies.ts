"use client";

import { useMemo } from "react";
import { useAsyncPeriodQuery } from "@/features/telecom/hooks/use-async-period-query";
import { presentAnomalies } from "@/features/telecom/lib/anomaly-view-model";
import { fetchAnomalies } from "@/features/telecom/lib/period-queries";
import type { ColumnMapping } from "@/features/telecom/types";

export function useAnomaliesPresentation(
  table: string,
  mapping: ColumnMapping,
  dateFrom: string,
  dateTo: string,
) {
  const enabled = Boolean(table && mapping && dateFrom && dateTo);
  const {
    data: rows,
    loading,
    error,
    refresh,
  } = useAsyncPeriodQuery(
    enabled,
    () => fetchAnomalies(table, mapping, dateFrom, dateTo),
    [table, mapping, dateFrom, dateTo],
    [],
  );
  const items = useMemo(() => presentAnomalies(rows), [rows]);
  return { items, rows, loading, error, refresh };
}
