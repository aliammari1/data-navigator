"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchChannelStatusMatrix,
  fetchChannelStatusStats,
} from "@/features/telecom/lib/canal-analytics";
import { buildCanalDateFilterModel } from "@/features/telecom/lib/canal-tab-view-model";
import { fetchAvailableDays } from "@/features/telecom/lib/period-queries";
import {
  fetchSpecChannelStats as _fetchSpecChannelStats,
  fetchSpecUnitAmountStats as _fetchSpecUnitAmountStats,
  type FetchSpecChannelStatsOptions,
  type SpecChRow,
  type SpecChStatusRow,
} from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type { ColumnMapping } from "@/features/telecom/types";

export function useCanalTab(getTableName: () => string, mapping: ColumnMapping) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [availableDays, setAvailableDays] = useState<string[]>([]);
  const [daysLoading, setDaysLoading] = useState(true);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [daysRetry, setDaysRetry] = useState(0);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    const table = getTableName();
    if (!table) {
      setAvailableDays([]);
      setDaysLoading(false);
      setDaysError(null);
      return;
    }
    let cancelled = false;
    setAvailableDays([]);
    setDaysLoading(true);
    setDaysError(null);
    void fetchAvailableDays(table, mapping)
      .then((days) => {
        if (!cancelled) setAvailableDays(days);
      })
      .catch(() => {
        if (!cancelled) setDaysError("Impossible de charger les dates disponibles.");
      })
      .finally(() => {
        if (!cancelled) setDaysLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [getTableName, mapping, daysRetry]);

  const dateFilter = buildCanalDateFilterModel(availableDays, dateFrom, dateTo);

  const fetchSpecChannelStats = useCallback(
    (
      channels: ChannelDef[],
      df: string,
      dt: string,
      options?: FetchSpecChannelStatsOptions,
    ): Promise<{ rows: SpecChRow[]; total: SpecChRow }> =>
      _fetchSpecChannelStats(getTableName(), channels, df, dt, mapping, undefined, options),
    [getTableName, mapping],
  );

  const fetchSpecStatusStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) =>
      fetchChannelStatusStats(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );

  const fetchSpecUnitAmountStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) =>
      _fetchSpecUnitAmountStats(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );

  const fetchSpecCanalStatusMatrix = useCallback(
    (channels: ChannelDef[], df: string, dt: string): Promise<SpecChStatusRow[]> =>
      fetchChannelStatusMatrix(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );

  return {
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    availableDays,
    daysLoading,
    daysError,
    retryDays: () => setDaysRetry((value) => value + 1),
    compareOpen,
    setCompareOpen,
    dateFilter,
    fetchSpecChannelStats,
    fetchSpecStatusStats,
    fetchSpecUnitAmountStats,
    fetchSpecCanalStatusMatrix,
  };
}
