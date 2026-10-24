"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChannelGroup } from "@/features/telecom/lib/canal-groups";
import {
  buildGroupSummaryDonutOption,
  buildGroupSummaryHbarOption,
} from "@/features/telecom/lib/chart-options";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import { groupSummaryModel } from "@/features/telecom/lib/telecom-view-models";

type FetchSpecChannelStats = (
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
) => Promise<{
  rows: { canal: string; nombre: number; montant: number }[];
  total: { canal: string; nombre: number; montant: number };
}>;

export function useGroupSummaryChart(
  groups: ChannelGroup[],
  dateFrom: string,
  dateTo: string,
  fetchSpecChannelStats: FetchSpecChannelStats,
) {
  const [model, setModel] = useState<Awaited<ReturnType<typeof groupSummaryModel>> | null>(null);
  const [loading, setLoading] = useState(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: groups are stable module constants
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    groupSummaryModel(groups, dateFrom, dateTo, fetchSpecChannelStats)
      .then((next) => {
        if (!cancelled) setModel(next);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dateFrom, dateTo, fetchSpecChannelStats]);

  const donutOption = useMemo(
    () => (model?.useDonut ? buildGroupSummaryDonutOption(model.data) : null),
    [model],
  );
  const hbarOption = useMemo(
    () => (!model?.useDonut ? buildGroupSummaryHbarOption(model?.data ?? []) : null),
    [model],
  );

  return { loading, model, donutOption, hbarOption };
}
