"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChannelDef } from "../../domain/report-engine";
import { specStatusTableViewModel } from "../../domain/status-presentation";
import type { SpecStatusResult } from "../../domain/types";

export function useSpecStatusTable(
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  fetchSpecStatusStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecStatusResult>,
) {
  const [data, setData] = useState<SpecStatusResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSpecStatusStats(channels, dateFrom, dateTo)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channels, dateFrom, dateTo, fetchSpecStatusStats]);

  const model = useMemo(() => specStatusTableViewModel(data), [data]);
  return { loading, data, model };
}
