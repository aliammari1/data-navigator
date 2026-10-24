"use client";

import { useMemo } from "react";
import { useAsyncPeriodQuery } from "@/features/telecom/hooks/use-async-period-query";
import { fetchSubStatusBreakdown } from "@/features/telecom/lib/period-queries";
import { subStatusPresentation } from "@/features/telecom/lib/status-presentation";
import type { ColumnMapping } from "@/features/telecom/types";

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
