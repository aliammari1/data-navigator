"use client";

import { useMemo, useState } from "react";
import { useAsyncPeriodQuery } from "@/features/telecom/hooks/use-async-period-query";
import { fetchPeriodKPI, type PeriodKPI } from "@/features/telecom/lib/period-queries";
import type { PeriodValue } from "@/features/telecom/lib/period-view-model";
import {
  presentPeriodComparisonTable,
  presentPeriodExecutiveKpis,
} from "@/features/telecom/lib/period-view-model";
import type { ColumnMapping } from "@/features/telecom/types";

export function usePeriodKpiCompare(
  table: string,
  mapping: ColumnMapping,
  initialA: PeriodValue,
  initialB: PeriodValue,
) {
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const enabled = Boolean(table && mapping);

  const {
    data: kpiA,
    loading: loadingA,
    error: errorA,
    refresh: refreshA,
  } = useAsyncPeriodQuery(
    enabled,
    () => fetchPeriodKPI(table, mapping, a.from, a.to),
    [table, mapping, a.from, a.to],
    null as PeriodKPI | null,
  );
  const {
    data: kpiB,
    loading: loadingB,
    error: errorB,
    refresh: refreshB,
  } = useAsyncPeriodQuery(
    enabled,
    () => fetchPeriodKPI(table, mapping, b.from, b.to),
    [table, mapping, b.from, b.to],
    null as PeriodKPI | null,
  );

  const error = errorA || errorB;
  const rows = useMemo(
    () => (error ? [] : presentPeriodComparisonTable(kpiA, kpiB)),
    [kpiA, kpiB, error],
  );
  const executiveKpis = useMemo(
    () => (error ? [] : presentPeriodExecutiveKpis(kpiA, kpiB)),
    [kpiA, kpiB, error],
  );

  return {
    a,
    setA,
    b,
    setB,
    kpiA,
    kpiB,
    rows,
    executiveKpis,
    loading: loadingA || loadingB,
    error,
    refresh: () => {
      refreshA();
      refreshB();
    },
  };
}
