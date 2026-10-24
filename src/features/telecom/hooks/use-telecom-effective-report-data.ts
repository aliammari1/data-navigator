"use client";

import { useMemo } from "react";
import { type ReplayDayData, selectReplaySlice } from "@/features/telecom/lib/replay-day";
import { deriveEffectiveTemporalData } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export function useTelecomEffectiveReportData(props: {
  sharedOverviewMode: boolean;
  replayDay: ReplayDayData | null;
  replayDate: string | null;
  dashboardTableName: string;
  selectedHour: number | null;
  rawKpi: Types.KPISummary | null;
  rawCanals: Types.CanalSummary[];
  rawStatusData: Types.StatusRow[];
  hourly: Types.HourlyRow[];
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  rawStatuses: Types.RawStatusRow[];
  remoteHourly?: Types.HourlyRow[];
  remoteOperators?: Types.OperatorRow[];
  remoteRegions?: Types.RegionRow[];
  remoteRawStatuses?: Types.RawStatusRow[];
}) {
  const {
    sharedOverviewMode,
    replayDay,
    replayDate,
    dashboardTableName,
    selectedHour,
    rawKpi,
    rawCanals,
    rawStatusData,
    hourly,
    operators,
    regions,
    rawStatuses,
    remoteHourly,
    remoteOperators,
    remoteRegions,
    remoteRawStatuses,
  } = props;

  const replaySlice = useMemo(
    () =>
      !sharedOverviewMode &&
      replayDay?.date === replayDate &&
      replayDay?.tableName === dashboardTableName &&
      rawKpi
        ? selectReplaySlice(replayDay, selectedHour, rawKpi, rawCanals)
        : null,
    [
      sharedOverviewMode,
      replayDay,
      replayDate,
      dashboardTableName,
      selectedHour,
      rawKpi,
      rawCanals,
    ],
  );

  const fallbackSlice = useMemo(
    () =>
      deriveEffectiveTemporalData({
        kpi: rawKpi,
        canals: rawCanals,
        statusData: rawStatusData,
        hourly: sharedOverviewMode ? (remoteHourly ?? []) : hourly,
        selectedHour,
      }),
    [rawKpi, rawCanals, rawStatusData, hourly, selectedHour, sharedOverviewMode, remoteHourly],
  );

  const effectiveKpi = replaySlice?.kpi ?? fallbackSlice.effectiveKpi;
  const effectiveCanals = replaySlice?.canals ?? fallbackSlice.effectiveCanals;
  const effectiveStatusData = replaySlice?.statusData ?? fallbackSlice.effectiveStatusData;
  const effectiveHourly =
    replaySlice?.hourly ?? (sharedOverviewMode ? (remoteHourly ?? []) : hourly);
  const effectiveOperators = sharedOverviewMode ? (remoteOperators ?? []) : operators;
  const effectiveRegions = sharedOverviewMode ? (remoteRegions ?? []) : regions;
  const effectiveRawStatuses = sharedOverviewMode ? (remoteRawStatuses ?? []) : rawStatuses;

  const replayPending = Boolean(
    (replayDate && !replaySlice && !sharedOverviewMode) ||
      (selectedHour !== null && !replaySlice && !sharedOverviewMode),
  );

  return {
    replaySlice,
    effectiveKpi,
    effectiveCanals,
    effectiveStatusData,
    effectiveHourly,
    effectiveOperators,
    effectiveRegions,
    effectiveRawStatuses,
    replayPending,
  };
}
