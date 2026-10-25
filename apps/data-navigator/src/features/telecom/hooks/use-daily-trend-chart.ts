"use client";

import { useEffect, useMemo, useState } from "react";
import { dailyTrendModel } from "@/features/telecom/lib/telecom-view-models";
import type * as Types from "@/features/telecom/types";

export function useDailyTrendChart(
  m: Types.ColumnMapping,
  fetchDailyTrend: (mapping: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>,
) {
  const [data, setData] = useState<Types.DailyTrendRow[] | null>(null);
  const [loading, setLoading] = useState(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: mapping stable after load
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchDailyTrend(m)
      .then((r) => {
        if (!cancelled) setData(r);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const chartData = useMemo(() => (data ? dailyTrendModel(data) : null), [data]);
  return { loading, data, chartData };
}
