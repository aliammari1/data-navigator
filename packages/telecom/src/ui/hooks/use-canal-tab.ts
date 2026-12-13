"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchChannelStatusMatrix, fetchChannelStatusStats } from "../../domain/canal-analytics";
import { buildCanalDateFilterModel } from "../../domain/canal-tab-view-model";
import { fetchAvailableDays } from "../../domain/period-queries";
import {
  fetchSpecChannelStats as _fetchSpecChannelStats,
  fetchSpecUnitAmountStats as _fetchSpecUnitAmountStats,
  detectAvailableColumns,
  type FetchSpecChannelStatsOptions,
  type SpecChRow,
  type SpecChStatusRow,
} from "../../domain/queries";
import type { ChannelDef } from "../../domain/report-engine";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import type { ColumnMapping } from "../../domain/types";

export function useCanalTab(getTableName: () => string, mapping: ColumnMapping) {
  const periodRange = useTelecomTimeStore((s) => s.periodRange);
  const setPeriodRange = useTelecomTimeStore((s) => s.setPeriodRange);
  const dateFrom = periodRange?.from ?? "";
  const dateTo = periodRange?.to ?? "";

  const setDateFrom = useCallback(
    (nextFrom: string) => {
      const currentTo = useTelecomTimeStore.getState().periodRange?.to ?? "";
      if (!nextFrom && !currentTo) {
        setPeriodRange(null);
      } else {
        setPeriodRange({ from: nextFrom || currentTo, to: currentTo || nextFrom });
      }
    },
    [setPeriodRange],
  );

  const setDateTo = useCallback(
    (nextTo: string) => {
      const currentFrom = useTelecomTimeStore.getState().periodRange?.from ?? "";
      if (!currentFrom && !nextTo) {
        setPeriodRange(null);
      } else {
        setPeriodRange({ from: currentFrom || nextTo, to: nextTo || currentFrom });
      }
    },
    [setPeriodRange],
  );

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
  // every layer- or group-based canal (ATB, USSD 136/170, Espaces TT, TOPNET…).
  // Detect once per table and share the result with every query below. Evict on empty to allow retries.
  const columnCache = useRef<Map<string, Promise<Set<string> | undefined>>>(new Map());
  const resolveColumns = useCallback((table: string): Promise<Set<string> | undefined> => {
    if (!table) return Promise.resolve(undefined);
    const byTable = columnCache.current;
    let pending = byTable.get(table);
    if (!pending) {
      pending = detectAvailableColumns(table).then((cols) => {
        if (cols.length === 0) byTable.delete(table);
        return cols.length > 0 ? new Set(cols.map((c) => c.toUpperCase())) : undefined;
      });
      byTable.set(table, pending);
    }
    return pending;
  }, []);

  const fetchSpecChannelStats = useCallback(
    (
      channels: ChannelDef[],
      df: string,
      dt: string,
      options?: FetchSpecChannelStatsOptions,
    ): Promise<{ rows: SpecChRow[]; total: SpecChRow }> => {
      const table = getTableName();
      return resolveColumns(table).then((cols) =>
        _fetchSpecChannelStats(table, channels, df, dt, mapping, cols, options),
      );
    },
    [getTableName, mapping, resolveColumns],
  );

  const fetchSpecStatusStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) => {
      const table = getTableName();
      return resolveColumns(table).then((cols) =>
        fetchChannelStatusStats(table, channels, df, dt, mapping, cols),
      );
    },
    [getTableName, mapping, resolveColumns],
  );

  const fetchSpecUnitAmountStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) => {
      const table = getTableName();
      return resolveColumns(table).then((cols) =>
        _fetchSpecUnitAmountStats(table, channels, df, dt, mapping, cols),
      );
    },
    [getTableName, mapping, resolveColumns],
  );

  const fetchSpecCanalStatusMatrix = useCallback(
    (channels: ChannelDef[], df: string, dt: string): Promise<SpecChStatusRow[]> => {
      const table = getTableName();
      return resolveColumns(table).then((cols) =>
        fetchChannelStatusMatrix(table, channels, df, dt, mapping, cols),
      );
    },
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
