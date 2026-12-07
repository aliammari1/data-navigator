"use client";

import { useMemo } from "react";
import { presentAnomalies } from "../../domain/anomaly-view-model";
import { fetchAnomalies } from "../../domain/period-queries";
import type { ColumnMapping } from "../../domain/types";
import { useAsyncPeriodQuery } from "./use-async-period-query";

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
