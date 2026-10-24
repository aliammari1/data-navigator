"use client";

import { useEffect, useMemo, useState } from "react";
import { canalDetectionModel } from "@/features/telecom/lib/telecom-view-models";
import type * as Types from "@/features/telecom/types";

export function useCanalDetector(
  m: Types.ColumnMapping,
  fetchServiceCodeRows: (mapping: Types.ColumnMapping) => Promise<Types.ServiceCodeRow[]>,
) {
  const [rows, setRows] = useState<Types.ServiceCodeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = () => setRefreshKey((k) => k + 1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey triggers manual refresh
  useEffect(() => {
    setLoading(true);
    fetchServiceCodeRows(m)
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [m, refreshKey]);

  const model = useMemo(() => canalDetectionModel(rows), [rows]);

  return { rows, loading, refresh, model };
}
