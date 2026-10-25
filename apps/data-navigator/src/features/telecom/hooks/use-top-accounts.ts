"use client";

import { useMemo, useState } from "react";
import { useAsyncPeriodQuery } from "@/features/telecom/hooks/use-async-period-query";
import { fetchTopAccounts } from "@/features/telecom/lib/period-queries";
import { presentTopAccountRows } from "@/features/telecom/lib/period-view-model";
import type { ColumnMapping } from "@/features/telecom/types";

export function useTopAccountsPresentation(
  table: string,
  mapping: ColumnMapping,
  dateFrom: string,
  dateTo: string,
) {
  const [by, setBy] = useState<"amount" | "count">("amount");
  const enabled = Boolean(table && mapping && dateFrom && dateTo);
  const {
    data: rows,
    loading,
    error,
    refresh,
  } = useAsyncPeriodQuery(
    enabled,
    () => fetchTopAccounts(table, mapping, dateFrom, dateTo, 25, by),
    [table, mapping, dateFrom, dateTo, by],
    [],
  );
  const presented = useMemo(() => presentTopAccountRows(rows, by), [rows, by]);
  return { by, setBy, presented, loading, error, refresh, rows };
}
