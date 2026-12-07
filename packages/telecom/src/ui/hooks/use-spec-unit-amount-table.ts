"use client";

import { useEffect, useMemo, useState } from "react";
import { buildSpecUnitAmountBarOption } from "../../domain/channel-view-model";
import type { ChannelDef } from "../../domain/report-engine";
import type { SpecUnitAmountResult } from "../../domain/types";

export function useSpecUnitAmountTable(
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  fetchSpecUnitAmountStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecUnitAmountResult>,
) {
  const [data, setData] = useState<SpecUnitAmountResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSpecUnitAmountStats(channels, dateFrom, dateTo)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channels, dateFrom, dateTo, fetchSpecUnitAmountStats]);

  const unitBarOption = useMemo(() => buildSpecUnitAmountBarOption(data), [data]);
  return { loading, data, unitBarOption };
}
