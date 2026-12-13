"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CANAL_CONFIG } from "../../domain/canal-config";
import { isTelecomDataset } from "../../domain/dataset-detection";
import { fetchDailyTrend, transactionDateExpr } from "../../domain/queries";
import { inferColumnMapping } from "../../domain/session-store";
import { canalCaseExpr, colExpr, hourExpr, statusNorm } from "../../domain/sql";
import type * as Types from "../../domain/types";
import { useTelecomAnalytics } from "../hooks/use-telecom-analytics";
import type { WidgetTelecomData } from "./widget-telecom-data";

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

interface WidgetDataset {
  id: string;
  name: string;
  tags: string[];
  columns: { name: string }[];
  updatedAt: string;
  viewName: string;
  tableName: string;
}

interface WidgetTelecomInputs {
  datasets: WidgetDataset[];
  activeDatasetId: string | null;
  widgetDate: string | null;
  needsDaily: boolean;
  storedMapping: Types.ColumnMapping;
  storedStatusMapping: Types.StatusMapping[];
  storedFileName: string;
  reportTableName: string;
  runReadOnlyQuery: (sql: string) => Promise<Record<string, unknown>[]>;
}

export function useWidgetTelecomData({
  datasets,
  activeDatasetId,
  widgetDate,
  needsDaily,
  storedMapping,
  storedStatusMapping,
  storedFileName,
  reportTableName,
  runReadOnlyQuery,
}: WidgetTelecomInputs): WidgetTelecomData {
  const firstLoad = useRef(true);
  const fileNameRef = useRef("");
  const [discoveredStatuses, setDiscoveredStatuses] = useState<Types.StatusMapping[]>([]);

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

  const tableName = activeTelecomDataset?.viewName || activeTelecomDataset?.tableName || "";
  const tableReady = Boolean(tableName);
  fileNameRef.current = activeTelecomDataset?.name ?? "";

  // The report publishes its effective mapping to the telecom store. When the
  // desktop shows another dataset, use the same inference as report bootstrap.
  const isReportMappingCurrent = Boolean(
    activeTelecomDataset &&
      reportTableName === tableName &&
      storedFileName === activeTelecomDataset.name,
  );
  const mapping = useMemo(
    () =>
      isReportMappingCurrent
        ? storedMapping
        : inferColumnMapping(activeTelecomDataset?.columns?.map((c) => c.name) ?? []),
    [activeTelecomDataset, isReportMappingCurrent, storedMapping],
  );
  const statusMapping = useMemo(() => {
    const saved = isReportMappingCurrent ? storedStatusMapping : [];
    const byCode = new Map(saved.map((entry) => [entry.rawCode, entry]));
    for (const entry of discoveredStatuses) {
      if (!byCode.has(entry.rawCode)) byCode.set(entry.rawCode, entry);
    }
    return [...byCode.values()];
  }, [discoveredStatuses, isReportMappingCurrent, storedStatusMapping]);

  const getTableName = useCallback(() => tableName, [tableName]);

  const analytics = useTelecomAnalytics({
    getTableName,
    mapping,
    loaded: tableReady,
    statusMapping,
    firstLoad,
    fileNameRef,
    onStatusMappingAdditions: (additions) => {
      setDiscoveredStatuses((prev) => [...prev, ...additions]);
    },
    onStatusMappingAutoMerge: (additions) => {
      setDiscoveredStatuses((prev) => [...prev, ...additions]);
    },
  });

  const dateQuery = useQuery({
    queryKey: [
      "widget-date-kpi",
      tableName,
      widgetDate,
      JSON.stringify(mapping),
      JSON.stringify(statusMapping),
    ],
    queryFn: async (): Promise<{
      kpi: Types.KPISummary;
      hourly: Types.HourlyRow[];
      canals: Types.CanalSummary[];
    } | null> => {
      const table = tableName;
      if (!widgetDate || !table) return null;
      const m = mapping;
      const dateExpr = transactionDateExpr(m.transactionDate);
      const sn = statusNorm(m, statusMapping);
      const hr = hourExpr(m);
      const canal = canalCaseExpr(m);
      const [kpiRows, hourlyRows, canalRows] = await Promise.all([
        runReadOnlyQuery(`
          WITH base AS (
            SELECT
              ${sn} AS _status,
              TRY_CAST(${colExpr(m.amount)} AS DOUBLE) AS _amt,
              CAST(${colExpr(m.msisdn)} AS VARCHAR) AS _id,
              TRY_CAST(${colExpr(m.processingTimeMs)} AS DOUBLE) AS _proc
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
              TRY_CAST(${colExpr(m.amount)} AS DOUBLE) AS _amt,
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
              TRY_CAST(${colExpr(m.amount)} AS DOUBLE) AS _amt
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
    },
    enabled: Boolean(widgetDate) && tableReady,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const dailyQuery = useQuery({
    queryKey: ["widget-daily-trend", tableName, JSON.stringify(mapping)],
    queryFn: async (): Promise<Types.DailyTrendRow[]> => {
      const table = tableName;
      if (!table) return [];
      return fetchDailyTrend(table, mapping);
    },
    enabled: needsDaily && tableReady,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    firstLoad.current = true;
    setDiscoveredStatuses([]);
  }, [activeTelecomDataset?.id]);

  const dateData = dateQuery.data ?? null;
  const effectiveKpi = widgetDate ? (dateData?.kpi ?? null) : analytics.kpi;
  const effectiveHourly = widgetDate ? (dateData?.hourly ?? []) : analytics.hourly;
  const effectiveCanals = widgetDate ? (dateData?.canals ?? []) : analytics.canals;

  let status: WidgetTelecomData["status"];
  let message = "";
  if (!tableReady) {
    status = "empty";
    message = "Aucun rapport télécom";
  } else if (widgetDate ? dateQuery.isError : Boolean(analytics.error)) {
    status = "error";
    message = "Données indisponibles";
  } else if (effectiveKpi) {
    status = "ready";
  } else if (widgetDate ? dateQuery.isPending : analytics.isFetching) {
    status = "loading";
    message = "Chargement…";
  } else {
    status = "empty";
    message = widgetDate ? "Aucune transaction pour cette date" : "Aucune donnée";
  }

  const dailyStatus = !tableReady
    ? "empty"
    : dailyQuery.isError
      ? "error"
      : dailyQuery.isPending
        ? "loading"
        : dailyQuery.data?.length
          ? "ready"
          : "empty";
  const dailyMessage = !tableReady
    ? "Aucun rapport télécom"
    : dailyStatus === "error"
      ? "Données indisponibles"
      : dailyStatus === "loading"
        ? "Chargement…"
        : "Pas assez de jours";

  return {
    ready: status === "ready",
    status,
    message,
    dailyStatus,
    dailyMessage,
    fileName: activeTelecomDataset?.name ?? "",
    kpi: effectiveKpi,
    canals: effectiveCanals,
    hourly: effectiveHourly,
    daily: dailyQuery.data ?? [],
    widgetDate,
  };
}
