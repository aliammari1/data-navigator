"use client";

import { useMemo } from "react";
import { fmtPct } from "../../domain/format";
import { kpiDeclinedSharePercent } from "../../domain/kpi-view-model";
import {
  presentOverviewCanalTableRows,
  presentOverviewStatusLegendRows,
} from "../../domain/overview-model";
import {
  overviewRevenueGroups,
  presentOverviewRevenueGroupCards,
} from "../../domain/revenue-presentation";
import type * as Types from "../../domain/types";

export function useOverviewTabPresentation(
  kpi: Types.KPISummary | null,
  canals: Types.CanalSummary[],
  statusData: Types.StatusRow[],
) {
  const revenueGroupData = useMemo(
    () => presentOverviewRevenueGroupCards(overviewRevenueGroups(canals)),
    [canals],
  );
  const statusLegendRows = useMemo(
    () => presentOverviewStatusLegendRows(statusData, kpi?.totalTransactions ?? 0),
    [statusData, kpi?.totalTransactions],
  );
  const canalTableRows = useMemo(() => presentOverviewCanalTableRows(canals), [canals]);
  const declinedShareLabel = useMemo(
    () => (kpi ? fmtPct(kpiDeclinedSharePercent(kpi)) : fmtPct(0)),
    [kpi],
  );

  return { revenueGroupData, statusLegendRows, canalTableRows, declinedShareLabel };
}
