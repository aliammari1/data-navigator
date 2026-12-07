"use client";

import { useMemo } from "react";
import { fetchSubStatusBreakdown } from "../../domain/period-queries";
import { subStatusPresentation } from "../../domain/status-presentation";
import type { ColumnMapping } from "../../domain/types";
import { useAsyncPeriodQuery } from "./use-async-period-query";

export function useSubStatusPresentation(
  table: string,
  mapping: ColumnMapping,
  dateFrom: string,
  dateTo: string,
) {
  const enabled = Boolean(table && mapping?.transactionDate && dateFrom && dateTo);
  const {
    data: rows,
    loading,
    error,
    refresh,
  } = useAsyncPeriodQuery(
    enabled,
    () => fetchSubStatusBreakdown(table, mapping, dateFrom, dateTo),
    [table, mapping, dateFrom, dateTo],
    [],
  );
  const presentation = useMemo(() => subStatusPresentation(rows), [rows]);
  return { ...presentation, loading, error, refresh, rows };
}
