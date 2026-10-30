"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchChannelStatusMatrix,
  fetchChannelStatusStats,
} from "@/features/telecom/lib/canal-analytics";
import { buildCanalDateFilterModel } from "@/features/telecom/lib/canal-tab-view-model";
import { fetchAvailableDays } from "@/features/telecom/lib/period-queries";
import {
  fetchSpecChannelStats as _fetchSpecChannelStats,
  fetchSpecUnitAmountStats as _fetchSpecUnitAmountStats,
  detectAvailableColumns,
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

  // Channel rules use ACCOUNT_LAYER_ID / ACCOUNT_GROUP_ID / ACCOUNT_MSISDN. Without the
  // real column list the SQL builder blanks the layer/group columns to NULL, which zeroes
  // every layer- or group-based canal (ATB, STB, USSD 136/170, Espaces TT, TOPNET…).
  // Detect once per table + mapping and share the result with every query below.
  const columnCache = useRef<{
    owner: unknown[];
    byTable: Map<string, Promise<Set<string> | undefined>>;
  } | null>(null);
  const resolveColumns = useCallback((): Promise<Set<string> | undefined> => {
    const table = getTableName();
    if (!table) return Promise.resolve(undefined);
    const owner = [getTableName, mapping];
    const cache = columnCache.current;
    if (!cache || cache.owner[0] !== owner[0] || cache.owner[1] !== owner[1]) {
      columnCache.current = { owner, byTable: new Map() };
    }
    const byTable = (columnCache.current as NonNullable<typeof columnCache.current>).byTable;
    let pending = byTable.get(table);
    if (!pending) {
      pending = detectAvailableColumns(table).then((cols) =>
        cols.length > 0 ? new Set(cols.map((c) => c.toUpperCase())) : undefined,
      );
      byTable.set(table, pending);
    }
    return pending;
  }, [getTableName, mapping]);

  const fetchSpecChannelStats = useCallback(
    (
      channels: ChannelDef[],
      df: string,
      dt: string,
      options?: FetchSpecChannelStatsOptions,
    ): Promise<{ rows: SpecChRow[]; total: SpecChRow }> =>
      resolveColumns().then((cols) =>
        _fetchSpecChannelStats(getTableName(), channels, df, dt, mapping, cols, options),
      ),
    [getTableName, mapping, resolveColumns],
  );

  const fetchSpecStatusStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) =>
      resolveColumns().then((cols) =>
        fetchChannelStatusStats(getTableName(), channels, df, dt, mapping, cols),
      ),
    [getTableName, mapping, resolveColumns],
  );

  const fetchSpecUnitAmountStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) =>
      resolveColumns().then((cols) =>
        _fetchSpecUnitAmountStats(getTableName(), channels, df, dt, mapping, cols),
      ),
    [getTableName, mapping, resolveColumns],
  );

  const fetchSpecCanalStatusMatrix = useCallback(
    (channels: ChannelDef[], df: string, dt: string): Promise<SpecChStatusRow[]> =>
      resolveColumns().then((cols) =>
        fetchChannelStatusMatrix(getTableName(), channels, df, dt, mapping, cols),
      ),
    [getTableName, mapping, resolveColumns],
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
