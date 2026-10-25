"use client";

import { useEffect, useMemo, useState } from "react";
import { specChannelTableViewModel } from "@/features/telecom/lib/channel-view-model";
import type {
  FetchSpecChannelStatsOptions,
  SpecChRow,
  SpecChStatusRow,
} from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";

export function useSpecChannelTable(
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
    options?: FetchSpecChannelStatsOptions,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>,
  fetchSpecCanalStatusMatrix?: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecChStatusRow[]>,
  channelStatsOptions?: FetchSpecChannelStatsOptions,
) {
  const [data, setData] = useState<{ rows: SpecChRow[]; total: SpecChRow } | null>(null);
  const [statusData, setStatusData] = useState<SpecChStatusRow[] | null>(null);
  const [loading, setLoading] = useState(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: channels are stable module constants
  useEffect(() => {
    let cancelled = false;
    const label = channels.map((c) => c.name).join(", ");
    setLoading(true);
    setData(null);
    setStatusData(null);

    const timeoutId = setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 30000);

    fetchSpecChannelStats(channels, dateFrom, dateTo, channelStatsOptions)
      .then((d) => {
        clearTimeout(timeoutId);
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        clearTimeout(timeoutId);
        console.error("[SpecChannelTable] failed", label, err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    if (fetchSpecCanalStatusMatrix) {
      fetchSpecCanalStatusMatrix(channels, dateFrom, dateTo)
        .then((d) => {
          if (!cancelled) setStatusData(d);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [
    dateFrom,
    dateTo,
    fetchSpecChannelStats,
    fetchSpecCanalStatusMatrix,
    channelStatsOptions?.amountSuccessOnly,
  ]);

  const model = useMemo(() => specChannelTableViewModel(data, statusData), [data, statusData]);

  return { loading, data, statusData, model };
}
