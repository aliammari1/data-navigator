import { runReadOnlyQuery } from "@/platform/duckdb/duckdb";
import type {
  CanalSummary,
  ColumnMapping,
  HourlyRow,
  KPISummary,
  StatusMapping,
  StatusRow,
} from "../types";
import { safeNum } from "./format";
import { detectAvailableColumns, transactionDateExpr } from "./queries";
import { canalCaseExpr, colExpr, hourExpr, qc, statusNorm, subscriberDistinctExpr } from "./sql";
import { DEFAULT_STATUS_MAPPINGS } from "./status-definitions";

interface ReplayGroup {
  hour: number;
  status: string;
  canal: string;
  total: number;
  amount: number;
}

interface ReplayDistinct {
  hour: number | null;
  uniqueCustomers: number;
  avgProcessingMs: number;
}

export interface ReplayDayData {
  tableName: string;
  date: string;
  groups: ReplayGroup[];
  distinct: ReplayDistinct[];
}

export async function fetchReplayDates(tableName: string, m: ColumnMapping): Promise<string[]> {
  const timestamp = transactionDateExpr(m.transactionDate);
  const rows = await runReadOnlyQuery(`
    WITH dated AS (
      SELECT CAST(${timestamp} AS DATE) AS day FROM ${qc(tableName)}
    )
    SELECT CAST(day AS VARCHAR) AS day
    FROM dated
    WHERE day IS NOT NULL
    GROUP BY day
    ORDER BY day
  `);
  return rows.map((row) => String(row.day ?? "").slice(0, 10)).filter(Boolean);
}

export async function fetchReplayDay(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  date: string,
): Promise<ReplayDayData> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid replay date");

  const dayFilter = `CAST(${transactionDateExpr(m.transactionDate)} AS DATE) = DATE '${date}'`;
  const hour = hourExpr(m);
  const status = statusNorm(m, sm);
  const canal = canalCaseExpr(m);
  const amount = colExpr(m.amount);
  const processing = colExpr(m.processingTimeMs);
  const availableCols = await detectAvailableColumns(tableName);
  const colSet = new Set(availableCols.map((c) => String(c).toUpperCase()));
  const customer = subscriberDistinctExpr(m, colSet);

  const [groupRows, distinctRows] = await Promise.all([
    runReadOnlyQuery(`
      WITH scoped AS (
        SELECT ${hour} AS hour, ${status} AS status, ${canal} AS canal,
               TRY_CAST(${amount} AS DOUBLE) AS amount
        FROM ${qc(tableName)}
        WHERE ${dayFilter} AND ${hour} BETWEEN 0 AND 23
      )
      SELECT hour, status, canal, COUNT(*) AS total, ROUND(SUM(amount), 3) AS amount
      FROM scoped
      GROUP BY hour, status, canal
      ORDER BY hour, status, canal
    `),
    runReadOnlyQuery(`
      WITH scoped AS (
        SELECT ${hour} AS hour, ${customer} AS customer,
               TRY_CAST(${processing} AS DOUBLE) AS processing_ms
        FROM ${qc(tableName)}
        WHERE ${dayFilter} AND ${hour} BETWEEN 0 AND 23
      )
      SELECT CASE WHEN GROUPING(hour) = 1 THEN NULL ELSE hour END AS hour,
             APPROX_COUNT_DISTINCT(customer) AS unique_customers,
             ROUND(AVG(processing_ms), 0) AS avg_proc_ms
      FROM scoped
      GROUP BY GROUPING SETS ((hour), ())
    `),
  ]);

  return {
    tableName,
    date,
    groups: groupRows.map((row) => ({
      hour: safeNum(row.hour),
      status: String(row.status ?? "OTHER"),
      canal: String(row.canal ?? "Other"),
      total: safeNum(row.total),
      amount: safeNum(row.amount),
    })),
    distinct: distinctRows.map((row) => ({
      hour: row.hour == null ? null : safeNum(row.hour),
      uniqueCustomers: safeNum(row.unique_customers),
      avgProcessingMs: safeNum(row.avg_proc_ms),
    })),
  };
}

const STATUS_ORDER = ["SUCCESS", "DECLINED", "INSTANCE", "REFUND", "SUBMITTED"];

export function selectReplaySlice(
  day: ReplayDayData,
  selectedHour: number | null,
  baseKpi: KPISummary,
  baseCanals: CanalSummary[],
): {
  kpi: KPISummary;
  canals: CanalSummary[];
  statusData: StatusRow[];
  hourly: HourlyRow[];
} {
  const hourly: HourlyRow[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    total: 0,
    success: 0,
    declined: 0,
    amount: 0,
  }));
  for (const group of day.groups) {
    const row = hourly[group.hour];
    if (!row) continue;
    row.total += group.total;
    if (group.status === "SUCCESS") {
      row.success += group.total;
      row.amount += group.amount;
    }
    if (group.status === "DECLINED") row.declined += group.total;
  }

  const groups =
    selectedHour === null ? day.groups : day.groups.filter((group) => group.hour === selectedHour);
  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const byStatus = new Map<string, StatusRow>();
  for (const group of groups) {
    const current = byStatus.get(group.status) ?? { status: group.status, count: 0, amount: 0 };
    current.count += group.total;
    current.amount += group.amount;
    byStatus.set(group.status, current);
  }
  const statusData = [...byStatus.values()].sort((a, b) => {
    const left = STATUS_ORDER.indexOf(a.status);
    const right = STATUS_ORDER.indexOf(b.status);
    return (left < 0 ? STATUS_ORDER.length : left) - (right < 0 ? STATUS_ORDER.length : right);
  });
  const count = (status: string) => byStatus.get(status)?.count ?? 0;
  const success = count("SUCCESS");
  const successAmount = byStatus.get("SUCCESS")?.amount ?? 0;
  const distinct = day.distinct.find((row) => row.hour === selectedHour);
  const peakHour = hourly.reduce(
    (peak, row) => (row.total > hourly[peak].total ? row.hour : peak),
    0,
  );

  const canals = baseCanals.map((base) => {
    const canalGroups = groups.filter((group) => group.canal === base.label);
    const canalTotal = canalGroups.reduce((sum, group) => sum + group.total, 0);
    const canalCount = (status: string) =>
      canalGroups
        .filter((group) => group.status === status)
        .reduce((sum, group) => sum + group.total, 0);
    const canalSuccess = canalCount("SUCCESS");
    const canalAmount = canalGroups
      .filter((group) => group.status === "SUCCESS")
      .reduce((sum, group) => sum + group.amount, 0);
    return {
      ...base,
      total: canalTotal,
      success: canalSuccess,
      declined: canalCount("DECLINED"),
      instance: canalCount("INSTANCE"),
      refund: canalCount("REFUND"),
      submitted: canalCount("SUBMITTED"),
      amount: canalAmount,
      successRate: canalTotal > 0 ? (canalSuccess / canalTotal) * 100 : 0,
      avgAmount: canalSuccess > 0 ? canalAmount / canalSuccess : 0,
      share: total > 0 ? (canalTotal / total) * 100 : 0,
    };
  });

  return {
    kpi: {
      ...baseKpi,
      totalTransactions: total,
      successCount: success,
      declinedCount: count("DECLINED"),
      instanceCount: count("INSTANCE"),
      refundCount: count("REFUND"),
      submittedCount: count("SUBMITTED"),
      successRate: total > 0 ? (success / total) * 100 : 0,
      totalAmount: successAmount,
      avgAmount: success > 0 ? successAmount / success : 0,
      avgProcessingMs: distinct?.avgProcessingMs ?? 0,
      uniqueCustomers: distinct?.uniqueCustomers ?? 0,
      peakHour,
      topErrorCode: "N/A",
    },
    canals,
    statusData,
    hourly,
  };
}
