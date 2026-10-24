"use client";

import { useEffect, useMemo, useState } from "react";
import { canalHeatmapChartModel } from "@/features/telecom/lib/chart-view-models";
import type * as Types from "@/features/telecom/types";

export function useCanalHeatmap(
  m: Types.ColumnMapping,
  fetchCanalHourlyMatrix: (mapping: Types.ColumnMapping) => Promise<Types.CanalHourCell[]>,
) {
  const [data, setData] = useState<Types.CanalHourCell[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"volume" | "rate">("volume");

  // biome-ignore lint/correctness/useExhaustiveDependencies: mapping stable after load
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchCanalHourlyMatrix(m)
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

  const chart = useMemo(
    () => (data && data.length > 0 ? canalHeatmapChartModel(data, viewMode) : null),
    [data, viewMode],
  );

  return { loading, data, viewMode, setViewMode, chart };
}
