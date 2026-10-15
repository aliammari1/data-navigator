"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import { useTelecomAnalytics } from "@/features/telecom/hooks/use-telecom-analytics";
import { CANAL_CONFIG } from "@/features/telecom/lib/canal-config";
import { isTelecomDataset } from "@/features/telecom/lib/dataset-detection";
import { fetchDailyTrend, transactionDateExpr } from "@/features/telecom/lib/queries";
import { canalCaseExpr, hourExpr, statusNorm } from "@/features/telecom/lib/sql";
import { DEFAULT_MAPPING } from "@/features/telecom/store";
import type * as Types from "@/features/telecom/types";
import { runReadOnlyQuery } from "@/platform/duckdb/duckdb";

/**
 * Live telecom analytics for the desktop widgets layer.
 *
 * Desktop widgets render on the bare canvas, outside the
 * `TelecomReportRuntimeProvider`, so we self-wire `useTelecomAnalytics` exactly
 * like `MissionControl` does: pick the freshest telecom dataset, feed its view
 * name into the hook, and surface only the read-only result + a `ready` flag.
 *
 * Call this ONCE (in `WidgetsLayer`) and pass the result down to each widget so
 * the (relatively heavy) DuckDB analytics pipeline runs a single time for all
 * tiles instead of once per widget.
 */
export interface WidgetTelecomData {
  /** Whether a telecom dataset is loaded and its KPIs are available. */
  ready: boolean;
  /** Name of the active telecom report (for labels). Empty when none. */
  fileName: string;
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  /** Per-day trend across the whole dataset (date filter does not apply). */
  daily: Types.DailyTrendRow[];
  widgetDate: string | null;
}

export function useWidgetTelecomData(): WidgetTelecomData {
  const datasets = useDataStore((s) => s.datasets);
  const activeDatasetId = useDataStore((s) => s.activeDatasetId);
  const widgetDate = useDesktopStore((s) => s.widgetDate);
  // Only run the (whole-dataset) daily query when a daily-trend widget is pinned.
  const needsDaily = useDesktopStore((s) => s.widgets.some((w) => w.type === "daily-trend"));

  const firstLoad = useRef(true);
  const fileNameRef = useRef("");
  const tableNameRef = useRef("");

  const [tableReady, setTableReady] = useState(false);
  const [statusMapping, setStatusMapping] = useState<Types.StatusMapping[]>([]);

  const telecomDatasets = useMemo(
    () =>
      datasets
        .filter(isTelecomDataset)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [datasets],
  );

  const activeTelecomDataset = useMemo(() => {
    const active = datasets.find((d) => d.id === activeDatasetId);
    if (active && isTelecomDataset(active)) return active;
    return telecomDatasets[0] ?? null;
  }, [datasets, activeDatasetId, telecomDatasets]);

  const getTableName = useCallback(() => tableNameRef.current, []);

  const analytics = useTelecomAnalytics({
    getTableName,
    mapping: DEFAULT_MAPPING,
    loaded: tableReady,
    statusMapping,
    firstLoad,
    fileNameRef,
    onStatusMappingAdditions: (additions) => {
      setStatusMapping((prev) => [...prev, ...additions]);
    },
  });

  const dateQuery = useQuery({
    queryKey: ["widget-date-kpi", tableNameRef.current, widgetDate],
    queryFn: async (): Promise<{
      kpi: Types.KPISummary;
      hourly: Types.HourlyRow[];
      canals: Types.CanalSummary[];
    } | null> => {
      const table = tableNameRef.current;
      if (!widgetDate || !table) return null;
      const m = DEFAULT_MAPPING;
      const dateExpr = transactionDateExpr(m.transactionDate);
      const sn = statusNorm(m, statusMapping);
      const hr = hourExpr(m);
      const canal = canalCaseExpr(m);
      try {
        const [kpiRows, hourlyRows, canalRows] = await Promise.all([
          runReadOnlyQuery(`
          WITH base AS (
            SELECT
              ${sn} AS _status,
              TRY_CAST("${m.amount}" AS DOUBLE) AS _amt,
              CAST("${m.msisdn}" AS VARCHAR) AS _id,
              TRY_CAST("${m.processingTimeMs || "TRANSACTION_PROCESSING_TIME"}" AS DOUBLE) AS _proc
            FROM "${table}"
            WHERE CAST(${dateExpr} AS DATE) = CAST('${widgetDate}' AS DATE)
          )
          SELECT
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE _status='SUCCESS') AS success_count,
            COUNT(*) FILTER (WHERE _status='DECLINED') AS declined_count,
            COUNT(*) FILTER (WHERE _status='REFUND') AS refund_count,
            COUNT(*) FILTER (WHERE _status='INSTANCE') AS instance_count,
            COUNT(*) FILTER (WHERE _status='SUBMITTED') AS submitted_count,
            ROUND(COUNT(*) FILTER (WHERE _status='SUCCESS')*100.0/NULLIF(COUNT(*),0),2) AS success_rate,
            ROUND(SUM(_amt) FILTER (WHERE _status='SUCCESS'),3) AS total_amount,
            APPROX_COUNT_DISTINCT(_id) AS unique_customers,
            ROUND(AVG(_proc), 0) AS avg_proc_ms
          FROM base
        `),
          runReadOnlyQuery(`
          WITH base AS (
            SELECT
              ${sn} AS _status,
              TRY_CAST("${m.amount}" AS DOUBLE) AS _amt,
              ${hr} AS _hour
            FROM "${table}"
            WHERE CAST(${dateExpr} AS DATE) = CAST('${widgetDate}' AS DATE)
          )
          SELECT
            _hour AS hour,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE _status='SUCCESS') AS success,
            COUNT(*) FILTER (WHERE _status='DECLINED') AS declined,
            COALESCE(ROUND(SUM(_amt) FILTER (WHERE _status='SUCCESS'),3),0) AS amount
          FROM base
          WHERE _hour IS NOT NULL
          GROUP BY 1
          ORDER BY 1
        `),
          runReadOnlyQuery(`
          WITH base AS (
            SELECT
              ${canal} AS _canal,
              ${sn} AS _status,
              TRY_CAST("${m.amount}" AS DOUBLE) AS _amt
            FROM "${table}"
            WHERE CAST(${dateExpr} AS DATE) = CAST('${widgetDate}' AS DATE)
          )
          SELECT
            _canal AS canal,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE _status='SUCCESS') AS success,
            COUNT(*) FILTER (WHERE _status='DECLINED') AS declined,
            COUNT(*) FILTER (WHERE _status='INSTANCE') AS instance,
            COUNT(*) FILTER (WHERE _status='REFUND') AS refund,
            COUNT(*) FILTER (WHERE _status='SUBMITTED') AS submitted,
            COALESCE(ROUND(SUM(_amt) FILTER (WHERE _status='SUCCESS'),3),0) AS amount
          FROM base
          GROUP BY 1
          ORDER BY 2 DESC
        `),
        ]);
        const r = kpiRows[0];
        if (!r || Number(r.total) === 0) return null;
        const totalAmount = Number(r.total_amount) || 0;
        const successCount = Number(r.success_count) || 0;
        const kpi: Types.KPISummary = {
          totalTransactions: Number(r.total),
          successCount,
          declinedCount: Number(r.declined_count),
          refundCount: Number(r.refund_count),
          instanceCount: Number(r.instance_count),
          submittedCount: Number(r.submitted_count),
          successRate: Number(r.success_rate),
          totalAmount,
          avgAmount: successCount > 0 ? Math.round((totalAmount / successCount) * 100) / 100 : 0,
          avgProcessingMs: Number(r.avg_proc_ms) || 0,
          uniqueCustomers: Number(r.unique_customers),
          peakHour: hourlyRows.reduce<{ hour: number; total: number }>(
            (max, h) =>
              Number(h.total) > max.total ? { hour: Number(h.hour), total: Number(h.total) } : max,
            { hour: 0, total: 0 },
          ).hour,
          topErrorCode: "",
        };
        const hourly: Types.HourlyRow[] = hourlyRows
          .filter((h) => h.hour !== null)
          .map((h) => ({
            hour: Number(h.hour),
            total: Number(h.total),
            success: Number(h.success),
            declined: Number(h.declined),
            amount: Number(h.amount),
          }));
        if (hourly.length > 0) {
          kpi.peakHour = hourly.reduce((max, h) => (h.total > max.total ? h : max), hourly[0]).hour;
        }

        const grandTotal = Number(r.total) || 1;
        const canals: Types.CanalSummary[] = canalRows.map((cr) => {
          const cTotal = Number(cr.total) || 0;
          const cSuccess = Number(cr.success) || 0;
          const cDeclined = Number(cr.declined) || 0;
          const cInstance = Number(cr.instance) || 0;
          const cRefund = Number(cr.refund) || 0;
          const cSubmitted = Number(cr.submitted) || 0;
          const cAmount = Number(cr.amount) || 0;
          const key = (Object.keys(CANAL_CONFIG).find(
            (k) => CANAL_CONFIG[k as Types.CanalKey].label === cr.canal || k === cr.canal,
          ) ?? "bill_payment") as Types.CanalKey;
          const cfg = CANAL_CONFIG[key];
          return {
            key,
            canal: String(cr.canal || cfg.label),
            label: cfg.label,
            shortLabel: cfg.shortLabel,
            total: cTotal,
            success: cSuccess,
            declined: cDeclined,
            instance: cInstance,
            refund: cRefund,
            submitted: cSubmitted,
            amount: cAmount,
            successRate: cTotal > 0 ? (cSuccess / cTotal) * 100 : 0,
            avgAmount: cSuccess > 0 ? cAmount / cSuccess : 0,
            share: (cTotal / grandTotal) * 100,
            icon: cfg.icon,
            color: cfg.color,
            bgColor: cfg.bg,
            borderColor: cfg.border,
          };
        });

        return { kpi, hourly, canals };
      } catch {
        return null;
      }
    },
    enabled: Boolean(widgetDate) && tableReady && Boolean(tableNameRef.current),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const dailyQuery = useQuery({
    queryKey: ["widget-daily-trend", tableNameRef.current, tableReady],
    queryFn: async (): Promise<Types.DailyTrendRow[]> => {
      const table = tableNameRef.current;
      if (!table) return [];
      return fetchDailyTrend(table, DEFAULT_MAPPING);
    },
    enabled: needsDaily && tableReady && Boolean(tableNameRef.current),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    if (!activeTelecomDataset) {
      setTableReady(false);
      tableNameRef.current = "";
      fileNameRef.current = "";
      return;
    }
    const viewName = activeTelecomDataset.viewName || activeTelecomDataset.tableName;
    if (!viewName) {
      setTableReady(false);
      tableNameRef.current = "";
      fileNameRef.current = activeTelecomDataset.name;
      return;
    }
    tableNameRef.current = viewName;
    fileNameRef.current = activeTelecomDataset.name;
    firstLoad.current = true;
    setTableReady(true);
  }, [activeTelecomDataset]);

  const dateData = dateQuery.data ?? null;
  const effectiveKpi = widgetDate ? (dateData?.kpi ?? null) : analytics.kpi;
  const effectiveHourly = widgetDate ? (dateData?.hourly ?? []) : analytics.hourly;
  const effectiveCanals = widgetDate ? (dateData?.canals ?? []) : analytics.canals;

  return {
    ready: tableReady && Boolean(widgetDate ? dateData?.kpi : analytics.kpi),
    fileName: activeTelecomDataset?.name ?? "",
    kpi: effectiveKpi,
    canals: effectiveCanals,
    hourly: effectiveHourly,
    daily: dailyQuery.data ?? [],
    widgetDate,
  };
}
