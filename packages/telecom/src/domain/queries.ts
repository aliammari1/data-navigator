import { CANAL_NODE_BY_ID, DEEP_CANAL_NODE_BY_ID, VFP_STATUS_CHANNELS } from "./canal-hierarchy";
import { CHANNEL_KEY_BY_LABEL, CHANNEL_LABEL_BY_KEY } from "./channel-registry";
import { safeNum } from "./format";
import { runReadOnlyQuery } from "./host-port";
import { refillRecord } from "./live-refill";
import {
  BILL_PAYMENT_CHANNELS,
  type ChannelDef,
  CREDIT_TRANSFER,
  EVOUCHER_ON_DEMAND_DATA,
  EVOUCHER_ON_DEMAND_VOIX,
  RECHARGE_DATA_EVOUCHER,
  RECHARGE_DATA_SABBA,
  RECHARGE_VOICE_FIXED_TTCASH,
  RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER,
  RECHARGE_VOICE_FIXED_VOUCHER_LEGACY,
  RECHARGE_VOICE_FIXED_VOUCHER_TBT,
  RECHARGE_VOICE_MOBILE_TTCASH,
  RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER,
  RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY,
  RECHARGE_VOICE_MOBILE_VOUCHER_TBT,
  VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
  VOUCHER_CONVERGENT_CARTE_GENERATION,
  VOUCHER_CONVERGENT_CARTE_REFUND,
  VOUCHER_FOR_PAYMENT,
} from "./report-engine";
import {
  canalCaseExpr,
  canalWhere,
  colExpr,
  hourExpr,
  qc,
  sqlLiteral,
  statusNorm,
  subscriberDistinctExpr,
} from "./sql";
import {
  buildRawStatusFilterForColumn,
  DEFAULT_STATUS_MAPPINGS,
  SPEC_DECLINED_FILTER,
  SPEC_INSTANCE_FILTER,
  SPEC_REFUND_FILTER,
  SPEC_STATUS_CODES,
  SPEC_SUCCESS_FILTER,
  VOUCHER_PAYMENT_STATUS_LABELS,
  voucherPaymentStatusPredicates,
} from "./status-definitions";
import { compileChannelCondition, type TelecomChannelSpec } from "./telecom-spec-schema";
import type {
  CanalHourCell,
  CanalKey,
  ColumnMapping,
  CustomerProfileData,
  DailyTrendRow,
  DeepHierarchyLeafStats,
  FilterState,
  HourlyRow,
  KPISummary,
  OperatorRow,
  RawRow,
  RawStatusRow,
  RegionRow,
  SortDir,
  SpecChStatusRow,
  StatusMapping,
  StatusRow,
  UnclassifiedCanalCombo,
} from "./types";

export const CANAL_KEY_TO_LABEL: Record<CanalKey, string> = CHANNEL_LABEL_BY_KEY;

// ─── Raw canal row (no React.ElementType — enrichment happens in page.tsx) ───────

export interface RawCanalRow {
  key: CanalKey;
  label: string;
  total: number;
  success: number;
  declined: number;
  refund: number;
  annulationGeneration?: number;
  annulationRedemption?: number;
  instance: number;
  submitted: number;
  amount: number;
  successRate: number;
  avgAmount: number;
  share: number;
}

// ─── Spec-based channel stats ─────────────────────────────────────────────────

export interface SpecChRow {
  canal: string;
  nombre: number;
  montant: number;
}

/** When false, montants include rows matching each channel condition regardless of success (Voucher For Payment type table). */
export interface FetchSpecChannelStatsOptions {
  amountSuccessOnly?: boolean;
}

export type { SpecChStatusRow } from "./types";

export { SPEC_DECLINED_FILTER, SPEC_INSTANCE_FILTER, SPEC_REFUND_FILTER, SPEC_SUCCESS_FILTER };

export function transactionDateExpr(dateColumn = "TRANSACTION_DATE"): string {
  const c = qc(dateColumn);

  return `COALESCE(
    TRY_CAST(${c} AS TIMESTAMP),
    TRY_CAST(CAST(${c} AS VARCHAR) AS TIMESTAMP),
    TRY_STRPTIME(CAST(${c} AS VARCHAR), '%Y-%m-%d %H:%M:%S'),
    TRY_STRPTIME(SPLIT_PART(CAST(${c} AS VARCHAR), ' ', 1), '%Y-%m-%d'),
    TRY_STRPTIME(CAST(${c} AS VARCHAR), '%d/%m/%Y %H:%M:%S'),
    TRY_STRPTIME(SPLIT_PART(CAST(${c} AS VARCHAR), ' ', 1), '%d/%m/%Y')
  )`;
}

export function transactionDayExpr(dateColumn = "TRANSACTION_DATE"): string {
  return `DATE_TRUNC('day', ${transactionDateExpr(dateColumn)})`;
}

export function transactionHourExpr(dateColumn = "TRANSACTION_DATE"): string {
  const c = qc(dateColumn);
  // Direct string extraction - much faster than EXTRACT(HOUR FROM transactionDateExpr())
  // Assumes format "DD/MM/YYYY HH:MM:SS" or "YYYY-MM-DD HH:MM:SS"
  return `TRY_CAST(SPLIT_PART(SPLIT_PART(CAST(${c} AS VARCHAR),' ',2),':',1) AS INTEGER)`;
}

function dateParamExpr(value: string): string {
  const v = sqlLiteral(value);

  return `COALESCE(
    TRY_STRPTIME(${v}, '%Y-%m-%d'),
    TRY_STRPTIME(${v}, '%m/%d/%Y'),
    TRY_STRPTIME(${v}, '%d/%m/%Y')
  )`;
}

export function buildSpecDateFilter(
  dateFrom: string,
  dateTo: string,
  dateColumn = "TRANSACTION_DATE",
): string {
  if (!dateFrom && !dateTo) return "";

  const e = transactionDateExpr(dateColumn);

  if (dateFrom && dateTo) {
    return ` AND CAST(${e} AS DATE) BETWEEN CAST(${dateParamExpr(
      dateFrom,
    )} AS DATE) AND CAST(${dateParamExpr(dateTo)} AS DATE)`;
  }

  if (dateFrom) {
    return ` AND CAST(${e} AS DATE) >= CAST(${dateParamExpr(dateFrom)} AS DATE)`;
  }

  return ` AND CAST(${e} AS DATE) <= CAST(${dateParamExpr(dateTo)} AS DATE)`;
}

/**
 * Parameterized half-open period filter (`[start, end)`) using DuckDB
 * positional parameters (`$1`, `$2`, …). Never interpolates user/scope dates.
 */
export interface ParameterizedSqlFragment {
  clause: string;
  params: string[];
  nextParamIndex: number;
}

/**
 * Builds a parameterized SQL `AND ...` clause for a half-open `[start, end)`
 * date window against `dateColumn`.
 */
export function buildParameterizedPeriodFilter(
  period: { start?: string; end?: string } | null | undefined,
  dateColumn = "TRANSACTION_DATE",
  startParamIndex = 1,
): ParameterizedSqlFragment {
  const start = period?.start?.trim() ?? "";
  const end = period?.end?.trim() ?? "";
  if (!start && !end) {
    return { clause: "", params: [], nextParamIndex: startParamIndex };
  }

  const expr = `CAST(${transactionDateExpr(dateColumn)} AS DATE)`;
  const clauses: string[] = [];
  const params: string[] = [];
  let idx = startParamIndex;

  if (start) {
    clauses.push(`${expr} >= CAST($${idx} AS DATE)`);
    params.push(start);
    idx += 1;
  }
  if (end) {
    clauses.push(`${expr} < CAST($${idx} AS DATE)`);
    params.push(end);
    idx += 1;
  }

  return {
    clause: ` AND ${clauses.join(" AND ")}`,
    params,
    nextParamIndex: idx,
  };
}

/**
 * SQL predicate for the global KPI-normalized success definition (`_status = 'SUCCESS'`).
 */
export function buildKpiNormalizedSuccessPredicate(statusAlias = "_status"): string {
  return `${statusAlias} = 'SUCCESS'`;
}

/**
 * Business-channel status predicates that apply Voucher For Payment Brand 98/99/100
 * rules on top of normalized transaction statuses.
 */
export interface BusinessChannelStatusPredicates {
  isVoucher: string;
  businessSuccess: string;
  businessRefund: string;
  annulationGeneration: string;
  annulationRedemption: string;
}

/**
 * Builds the voucher-aware business-channel success and refund SQL predicates
 * shared by `fetchRawCanalSummaries` and the verified metric catalog.
 */
export function buildBusinessChannelStatusPredicates(
  statusAlias = "_status",
  brandAlias = "_brand",
  canalAlias = "canal_group",
): BusinessChannelStatusPredicates {
  const normalizedSuccess = buildKpiNormalizedSuccessPredicate(statusAlias);
  const normalizedRefund = `${statusAlias} = 'REFUND'`;
  const voucherStatus = voucherPaymentStatusPredicates(
    normalizedSuccess,
    normalizedRefund,
    brandAlias,
  );
  const isVoucher = `${canalAlias} = ${sqlLiteral(CHANNEL_LABEL_BY_KEY.voucher_for_payment)}`;
  return {
    isVoucher,
    businessSuccess: `((${normalizedSuccess} AND NOT (${isVoucher})) OR (${isVoucher} AND ${voucherStatus.success}))`,
    businessRefund: `((${normalizedRefund} AND NOT (${isVoucher})) OR (${isVoucher} AND ${voucherStatus.annulation}))`,
    annulationGeneration: voucherStatus.annulationGeneration,
    annulationRedemption: voucherStatus.annulationRedemption,
  };
}

// ─── Query functions ──────────────────────────────────────────────────────────

export async function fetchKPI(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  availableCols?: Set<string>,
  dateFrom = "",
  dateTo = "",
): Promise<KPISummary | null> {
  // The enriched-view materialization is disabled (ensureTelecomEnrichedView
  // always resolves false — the renderer DuckDB channel is read-only), so the
  // raw-table fallback below is the only live path.
  const mapKpiRow = (r: Record<string, unknown>): KPISummary => ({
    totalTransactions: safeNum(r.total),
    successCount: safeNum(r.success_count),
    declinedCount: safeNum(r.declined_count),
    refundCount: safeNum(r.refund_count),
    instanceCount: safeNum(r.instance_count),
    submittedCount: safeNum(r.submitted_count),
    successRate: safeNum(r.success_rate),
    totalAmount: safeNum(r.total_amount),
    avgAmount: safeNum(r.avg_amount),
    avgProcessingMs: safeNum(r.avg_proc_ms),
    uniqueCustomers: safeNum(r.unique_customers),
    peakHour: safeNum(r.peak_hour),
    topErrorCode: String(r.top_error ?? "N/A"),
  });

  const sn = statusNorm(m, sm);
  const amt = colExpr(m.amount);
  const pms = colExpr(m.processingTimeMs);
  const id = subscriberDistinctExpr(m, availableCols);
  const ec = colExpr(m.errorCode);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
        WITH base AS (
          SELECT
            ${sn}                          AS _status,
            TRY_CAST(${amt} AS DOUBLE)     AS _amt,
            TRY_CAST(${pms} AS DOUBLE)     AS _pms,
            ${id}                          AS _id,
            CAST(${ec} AS VARCHAR)         AS _ec,
            ${hourExpr(m)}                 AS _hr
          FROM ${qc(tableName)}
          WHERE 1=1 ${df}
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
          ROUND(AVG(_amt) FILTER (WHERE _status='SUCCESS'),3) AS avg_amount,
          ROUND(AVG(_pms),0) AS avg_proc_ms,
          APPROX_COUNT_DISTINCT(_id) AS unique_customers,
          MODE(_hr) AS peak_hour,
          MODE(_ec) AS top_error
        FROM base
      `);
    return rows[0] ? mapKpiRow(rows[0]) : null;
  } catch {
    return null;
  }
}

export async function fetchRawCanalSummaries(
  tableName: string,
  m: ColumnMapping,
  totalTx: number,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  availableCols?: Set<string>,
  dateFrom = "",
  dateTo = "",
): Promise<RawCanalRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const canal = canalCaseExpr(m, availableCols);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  const { isVoucher, businessSuccess, businessRefund, annulationGeneration, annulationRedemption } =
    buildBusinessChannelStatusPredicates("_status", "_brand", "canal_group");
  try {
    const rows = await runReadOnlyQuery(`
      WITH classified AS (
        SELECT
          ${canal} AS canal_group,
          ${sn} AS _status,
          TRY_CAST(BRAND_D AS INT) AS _brand,
          TRY_CAST(${amt} AS DOUBLE) AS _amount
        FROM ${qc(tableName)}
        WHERE 1=1 ${df}
      )
      SELECT
        canal_group,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${businessSuccess}) AS success,
        COUNT(*) FILTER (WHERE _status = 'DECLINED') AS declined,
        COUNT(*) FILTER (WHERE ${businessRefund}) AS refund,
        COUNT(*) FILTER (WHERE ${isVoucher} AND ${annulationGeneration}) AS annulation_generation,
        COUNT(*) FILTER (WHERE ${isVoucher} AND ${annulationRedemption}) AS annulation_redemption,
        COUNT(*) FILTER (WHERE _status = 'INSTANCE') AS instance,
        COUNT(*) FILTER (WHERE _status = 'SUBMITTED') AS submitted,
        ROUND(SUM(_amount) FILTER (WHERE ${businessSuccess}), 3) AS amount,
        ROUND(AVG(_amount) FILTER (WHERE ${businessSuccess}), 3) AS avg_amount
      FROM classified
      GROUP BY 1 ORDER BY 2 DESC
    `);
    const total = totalTx || rows.reduce((a, r) => a + safeNum(r.total), 0);
    return rows.flatMap((r) => {
      const key = CHANNEL_KEY_BY_LABEL.get(String(r.canal_group));
      if (!key) return [];
      const t = safeNum(r.total);
      const s = safeNum(r.success);
      return [
        {
          key,
          label: CANAL_KEY_TO_LABEL[key],
          total: t,
          success: s,
          declined: safeNum(r.declined),
          refund: safeNum(r.refund),
          ...(key === "voucher_for_payment"
            ? {
                annulationGeneration: safeNum(r.annulation_generation),
                annulationRedemption: safeNum(r.annulation_redemption),
              }
            : {}),
          instance: safeNum(r.instance),
          submitted: safeNum(r.submitted),
          amount: safeNum(r.amount),
          successRate: t > 0 ? (s / t) * 100 : 0,
          avgAmount: safeNum(r.avg_amount),
          share: total > 0 ? (t / total) * 100 : 0,
        },
      ];
    });
  } catch {
    return [];
  }
}

export async function fetchHourly(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  dateFrom = "",
  dateTo = "",
): Promise<HourlyRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const hr = hourExpr(m);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        ${hr}                                             AS hour,
        COUNT(*)                                          AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        COUNT(*) FILTER (WHERE ${sn}='DECLINED') AS declined,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3)          AS amount
      FROM ${qc(tableName)}
      WHERE ${hr} BETWEEN 0 AND 23 ${df}
      GROUP BY 1 ORDER BY 1
    `);
    return rows.map((r) => ({
      hour: safeNum(r.hour),
      total: safeNum(r.total),
      success: safeNum(r.success),
      declined: safeNum(r.declined),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchStatusBreakdown(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  dateFrom = "",
  dateTo = "",
): Promise<StatusRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT ${sn} AS status,
             COUNT(*) AS count,
             ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3) AS amount
      FROM ${qc(tableName)}
      WHERE 1=1 ${df}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 500
    `);
    return rows.map((r) => ({
      status: String(r.status ?? "UNKNOWN"),
      count: safeNum(r.count),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchOperators(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  dateFrom = "",
  dateTo = "",
): Promise<OperatorRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const op = qc(m.operator);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  const mapRows = (
    rows: Record<string, unknown>[],
    accountType: "source" | "destination",
  ): OperatorRow[] =>
    rows.map((r) => ({
      operator: String(r.operator ?? ""),
      total: safeNum(r.total),
      success: safeNum(r.success),
      amount: safeNum(r.amount),
      successRate: safeNum(r.total) > 0 ? (safeNum(r.success) / safeNum(r.total)) * 100 : 0,
      accountType,
    }));
  try {
    const srcRows = await runReadOnlyQuery(`
      SELECT
        COALESCE(CAST(${op} AS VARCHAR),'Inconnu')    AS operator,
        COUNT(*)                                       AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3)       AS amount
      FROM ${qc(tableName)}
      WHERE ${op} IS NOT NULL AND CAST(${op} AS VARCHAR) <> ''${df}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 50
    `);
    const dstCol = qc("GENERATION_ACCOUNT_NAME");
    let dstRows: Record<string, unknown>[] = [];
    try {
      dstRows = await runReadOnlyQuery(`
        SELECT
          COALESCE(CAST(${dstCol} AS VARCHAR),'Inconnu') AS operator,
          COUNT(*)                                        AS total,
          COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
          ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3)        AS amount
        FROM ${qc(tableName)}
        WHERE ${dstCol} IS NOT NULL AND CAST(${dstCol} AS VARCHAR) <> ''
        GROUP BY 1 ORDER BY 2 DESC LIMIT 50
      `);
    } catch {
      /* column may not exist */
    }
    return [...mapRows(srcRows, "source"), ...mapRows(dstRows, "destination")];
  } catch {
    return [];
  }
}

export async function fetchOperatorsForGroup(
  tableName: string,
  m: ColumnMapping,
  groupKeys: CanalKey[],
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  subchannels?: ChannelDef[],
  dateFrom = "",
  dateTo = "",
): Promise<OperatorRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const op = qc("ACCOUNT_MSISDN");
  const accountName = qc("ACCOUNT_NAME");
  const canal = canalCaseExpr(m);
  const labels = groupKeys.map((k) => sqlLiteral(CANAL_KEY_TO_LABEL[k])).join(", ");
  const subfilter = subchannels?.length
    ? `AND (${subchannels.map((channel) => `(${channel.condition})`).join(" OR ")})`
    : "";
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        COALESCE(CAST(${op} AS VARCHAR), 'Inconnu') AS operator,
        MAX(CAST(${accountName} AS VARCHAR)) AS accountName,
        COUNT(*)                                    AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)), 3)  AS amount
      FROM ${qc(tableName)}
      WHERE (${canal}) IN (${labels})
        ${subfilter}
        ${df}
        AND ${op} IS NOT NULL AND CAST(${op} AS VARCHAR) <> ''
      GROUP BY 1 ORDER BY 3 DESC LIMIT 100
    `);
    return rows.map((r) => ({
      operator: String(r.operator ?? ""),
      accountName: String(r.accountName ?? ""),
      total: safeNum(r.total),
      success: safeNum(r.success),
      amount: safeNum(r.amount),
      successRate: safeNum(r.total) > 0 ? (safeNum(r.success) / safeNum(r.total)) * 100 : 0,
      accountType: "source" as const,
    }));
  } catch {
    return [];
  }
}

export async function fetchRegionsForGroup(
  tableName: string,
  m: ColumnMapping,
  groupKeys: CanalKey[],
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  dateFrom = "",
  dateTo = "",
): Promise<RegionRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const reg = qc(m.region);
  const canal = canalCaseExpr(m);
  const labels = groupKeys.map((k) => sqlLiteral(CANAL_KEY_TO_LABEL[k])).join(", ");
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        COALESCE(CAST(${reg} AS VARCHAR), 'Inconnu') AS region,
        COUNT(*)                                     AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)), 3)   AS amount
      FROM ${qc(tableName)}
      WHERE (${canal}) IN (${labels})
        ${df}
        AND ${reg} IS NOT NULL AND CAST(${reg} AS VARCHAR) NOT IN ('', 'NULL')
      GROUP BY 1 ORDER BY 4 DESC LIMIT 50
    `);
    return rows.map((r) => ({
      region: String(r.region ?? ""),
      total: safeNum(r.total),
      success: safeNum(r.success),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchDestinationsForGroup(
  tableName: string,
  m: ColumnMapping,
  groupKeys: CanalKey[],
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  subchannels?: ChannelDef[],
  dateFrom = "",
  dateTo = "",
): Promise<OperatorRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const dst = qc("CUSTOMER_MSISDN");
  const canal = canalCaseExpr(m);
  const labels = groupKeys.map((k) => sqlLiteral(CANAL_KEY_TO_LABEL[k])).join(", ");
  const subfilter = subchannels?.length
    ? `AND (${subchannels.map((channel) => `(${channel.condition})`).join(" OR ")})`
    : "";
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        COALESCE(CAST(${dst} AS VARCHAR), 'Inconnu') AS operator,
        COUNT(*)                                     AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)), 3)   AS amount
      FROM ${qc(tableName)}
      WHERE (${canal}) IN (${labels})
        ${subfilter}
        ${df}
        AND ${dst} IS NOT NULL AND CAST(${dst} AS VARCHAR) <> ''
      GROUP BY 1 ORDER BY 2 DESC LIMIT 100
    `);
    return rows.map((r) => ({
      operator: String(r.operator ?? ""),
      total: safeNum(r.total),
      success: safeNum(r.success),
      amount: safeNum(r.amount),
      successRate: safeNum(r.total) > 0 ? (safeNum(r.success) / safeNum(r.total)) * 100 : 0,
      accountType: "destination" as const,
    }));
  } catch {
    return [];
  }
}

export async function fetchRegions(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  dateFrom = "",
  dateTo = "",
): Promise<RegionRow[]> {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const reg = qc(m.region);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        COALESCE(CAST(${reg} AS VARCHAR),'Inconnu') AS region,
        COUNT(*)                                     AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3)     AS amount
      FROM ${qc(tableName)}
      WHERE ${reg} IS NOT NULL AND CAST(${reg} AS VARCHAR) NOT IN ('','NULL')${df}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 20
    `);
    return rows.map((r) => ({
      region: String(r.region ?? ""),
      total: safeNum(r.total),
      success: safeNum(r.success),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchCanalHourly(
  tableName: string,
  m: ColumnMapping,
  key: CanalKey,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): Promise<HourlyRow[]> {
  const where = canalWhere(m);
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const hr = hourExpr(m);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        ${hr}                                             AS hour,
        COUNT(*)                                          AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        COUNT(*) FILTER (WHERE ${sn}='DECLINED') AS declined,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3)          AS amount
      FROM ${qc(tableName)}
      WHERE ${where[key]}
        AND ${hr} BETWEEN 0 AND 23
      GROUP BY 1 ORDER BY 1
    `);
    return rows.map((r) => ({
      hour: safeNum(r.hour),
      total: safeNum(r.total),
      success: safeNum(r.success),
      declined: safeNum(r.declined),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchCanalHourlyMatrix(
  tableName: string,
  m: ColumnMapping,
  dateFrom = "",
  dateTo = "",
): Promise<CanalHourCell[]> {
  const sn = statusNorm(m);
  const hr = hourExpr(m);
  const canal = canalCaseExpr(m);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        ${canal}  AS canal,
        ${hr}     AS hour,
        COUNT(*)  AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success
      FROM ${qc(tableName)}
      WHERE ${hr} BETWEEN 0 AND 23
        AND ${canal} != 'Other'${df}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `);
    return rows.map((r) => ({
      canal: String(r.canal ?? ""),
      hour: safeNum(r.hour),
      total: safeNum(r.total),
      success: safeNum(r.success),
    }));
  } catch {
    return [];
  }
}

export async function fetchDailyTrend(
  tableName: string,
  m: ColumnMapping,
  dateFrom = "",
  dateTo = "",
): Promise<DailyTrendRow[]> {
  const sn = statusNorm(m);
  const amt = qc(m.amount);
  const dayExpr = transactionDayExpr(m.transactionDate);
  const df = buildSpecDateFilter(dateFrom, dateTo, m.transactionDate);

  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        CAST(${dayExpr} AS VARCHAR) AS day,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
        COUNT(*) FILTER (WHERE ${sn}='DECLINED') AS declined,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)), 3) AS amount
      FROM ${qc(tableName)}
      WHERE ${dayExpr} IS NOT NULL${df}
      GROUP BY 1
      ORDER BY 1
    `);

    if (rows.length < 2) return [];

    return rows.map((r) => ({
      day: String(r.day ?? "").slice(0, 10),
      total: safeNum(r.total),
      success: safeNum(r.success),
      declined: safeNum(r.declined),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchCustomerProfile(
  tableName: string,
  m: ColumnMapping,
  msisdn: string,
): Promise<CustomerProfileData | null> {
  const sn = statusNorm(m);
  const amt = qc(m.amount);
  const ms = qc(m.msisdn);
  const hr = hourExpr(m);
  const canal = canalCaseExpr(m);
  const ec = qc(m.errorCode);
  const cname = qc(m.serviceName);
  const msLiteral = sqlLiteral(msisdn);
  try {
    const [agg, hourly, recent] = await Promise.all([
      runReadOnlyQuery(`
        SELECT
          CAST(${ms} AS VARCHAR)                                           AS msisdn,
          COALESCE(MAX(CAST(${cname} AS VARCHAR)), CAST(${ms} AS VARCHAR)) AS name,
          COUNT(*)                                                         AS total,
          COUNT(*) FILTER (WHERE ${sn}='SUCCESS') AS success,
          COUNT(*) FILTER (WHERE ${sn}='DECLINED') AS declined,
          ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)), 3)                       AS total_amount,
          ROUND(AVG(TRY_CAST(${amt} AS DOUBLE)), 3)                       AS avg_amount,
          MODE(${canal})                                                   AS fav_canal,
          MODE(${hr})                                                      AS peak_hour,
          COALESCE(MODE(CAST(${ec} AS VARCHAR)), '')                      AS top_error
        FROM ${qc(tableName)}
        WHERE CAST(${ms} AS VARCHAR) = ${msLiteral}
        GROUP BY 1
      `),
      runReadOnlyQuery(`
        SELECT ${hr} AS hour, COUNT(*) AS total
        FROM ${qc(tableName)}
        WHERE CAST(${ms} AS VARCHAR) = ${msLiteral}
          AND ${hr} BETWEEN 0 AND 23
        GROUP BY 1 ORDER BY 1
      `),
      runReadOnlyQuery(`
        SELECT * FROM ${qc(tableName)}
        WHERE CAST(${ms} AS VARCHAR) = ${msLiteral}
        ORDER BY ${transactionDateExpr(m.transactionDate)} DESC NULLS LAST
        LIMIT 50
      `),
    ]);
    if (!agg[0]) return null;
    const a = agg[0];
    return {
      msisdn: String(a.msisdn ?? msisdn),
      name: String(a.name ?? msisdn),
      group: "",
      total: safeNum(a.total),
      success: safeNum(a.success),
      declined: safeNum(a.declined),
      totalAmount: safeNum(a.total_amount),
      avgAmount: safeNum(a.avg_amount),
      favoriteCanal: String(a.fav_canal ?? "—"),
      peakHour: safeNum(a.peak_hour),
      topError: String(a.top_error ?? ""),
      hourly: hourly.map((r) => ({
        hour: safeNum(r.hour),
        total: safeNum(r.total),
      })),
      recentTx: recent,
    };
  } catch {
    return null;
  }
}

export async function fetchCanalRows(
  tableName: string,
  m: ColumnMapping,
  key: CanalKey,
  limit = 100,
): Promise<RawRow[]> {
  const where = canalWhere(m);
  try {
    return await runReadOnlyQuery(`
      SELECT * FROM ${qc(tableName)}
      WHERE ${where[key]}
      LIMIT ${limit}
    `);
  } catch {
    return [];
  }
}

/**
 * Build the WHERE clause for the raw-data grid from a FilterState.
 * Returns "" when no filter is active (full table). The clause is invariant
 * across pagination and sorting, which lets the count be cached separately.
 */
function buildFilteredWhere(
  m: ColumnMapping,
  f: FilterState,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): string {
  const sn = statusNorm(m, sm);
  const amt = qc(m.amount);
  const reg = qc(m.region);
  const op = qc(m.operator);
  const ms = qc(m.msisdn);
  const sn2 = qc(m.serviceName);
  const conds: string[] = [];
  if (f.status) conds.push(`${sn} = ${sqlLiteral(f.status)}`);
  if (f.canal) {
    const node = DEEP_CANAL_NODE_BY_ID.get(f.canal) ?? CANAL_NODE_BY_ID.get(f.canal);
    if (node && node.channels.length > 0) {
      conds.push(`(${node.channels.map((c) => `(${c.condition})`).join(" OR ")})`);
    } else {
      const w = canalWhere(m);
      if (f.canal in w) {
        conds.push(w[f.canal as CanalKey]);
      }
    }
  }
  if (f.region)
    conds.push(`UPPER(CAST(${reg} AS VARCHAR)) = ${sqlLiteral(f.region.toUpperCase())}`);
  if (f.operator)
    conds.push(`UPPER(CAST(${op} AS VARCHAR)) = ${sqlLiteral(f.operator.toUpperCase())}`);
  if (f.minAmount != null && String(f.minAmount).trim() !== "") {
    const minAmount = Number(f.minAmount);
    if (Number.isFinite(minAmount)) {
      conds.push(`TRY_CAST(${amt} AS DOUBLE) >= ${minAmount}`);
    }
  }
  if (f.maxAmount != null && String(f.maxAmount).trim() !== "") {
    const maxAmount = Number(f.maxAmount);
    if (Number.isFinite(maxAmount)) {
      conds.push(`TRY_CAST(${amt} AS DOUBLE) <= ${maxAmount}`);
    }
  }
  if (f.search) {
    const s = sqlLiteral(`%${f.search}%`);
    conds.push(`(CAST(${ms} AS VARCHAR) LIKE ${s} OR CAST(${sn2} AS VARCHAR) LIKE ${s})`);
  }
  if (f.dateFrom || f.dateTo) {
    const df = buildSpecDateFilter(f.dateFrom ?? "", f.dateTo ?? "", m.transactionDate);
    if (df) {
      conds.push(df.replace(/^\s*AND\s+/i, ""));
    }
  }
  return conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
}

/**
 * Count rows matching the filter. The result is invariant across page/sort
 * for the same filter, so callers should cache it by filter hash and avoid
 * re-running it on every pagination/sort change (it is a full filtered scan).
 */
export async function fetchFilteredCount(
  tableName: string,
  m: ColumnMapping,
  f: FilterState,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): Promise<number> {
  const where = buildFilteredWhere(m, f, sm);
  try {
    const cnt = await runReadOnlyQuery(`SELECT COUNT(*) AS cnt FROM ${qc(tableName)} ${where}`);
    return safeNum(cnt[0]?.cnt);
  } catch {
    return 0;
  }
}

/**
 * Fetch one page of filtered rows. No COUNT — pagination/sort never trigger a
 * full-table count scan; pair with `fetchFilteredCount` (cached by filter).
 */
export async function fetchFilteredPage(
  tableName: string,
  m: ColumnMapping,
  f: FilterState,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  limit = 50,
  offset = 0,
  sortCol = "",
  sortDir: SortDir = "desc",
): Promise<RawRow[]> {
  const where = buildFilteredWhere(m, f, sm);
  const orderBy = sortCol ? `ORDER BY ${qc(sortCol)} ${sortDir === "asc" ? "ASC" : "DESC"}` : "";
  try {
    return await runReadOnlyQuery(
      `SELECT * FROM ${qc(tableName)} ${where} ${orderBy} LIMIT ${limit} OFFSET ${offset}`,
    );
  } catch {
    return [];
  }
}

export async function fetchFiltered(
  tableName: string,
  m: ColumnMapping,
  f: FilterState,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  limit = 50,
  offset = 0,
  sortCol = "",
  sortDir: SortDir = "desc",
): Promise<{ rows: RawRow[]; total: number }> {
  const where = buildFilteredWhere(m, f, sm);
  const orderBy = sortCol ? `ORDER BY ${qc(sortCol)} ${sortDir === "asc" ? "ASC" : "DESC"}` : "";
  try {
    const [cnt, data] = await Promise.all([
      runReadOnlyQuery(`SELECT COUNT(*) AS cnt FROM ${qc(tableName)} ${where}`),
      runReadOnlyQuery(
        `SELECT * FROM ${qc(tableName)} ${where} ${orderBy} LIMIT ${limit} OFFSET ${offset}`,
      ),
    ]);
    return { rows: data, total: safeNum(cnt[0]?.cnt) };
  } catch {
    return { rows: [], total: 0 };
  }
}

export async function detectAvailableColumns(tableName: string): Promise<string[]> {
  try {
    const rows = await runReadOnlyQuery(`DESCRIBE ${qc(tableName)}`);
    return rows.map((r) => String(r.column_name ?? ""));
  } catch {
    return [];
  }
}

export async function fetchDistinctStatuses(
  tableName: string,
  m: ColumnMapping,
): Promise<RawStatusRow[]> {
  const s = colExpr(m.status);
  const amt = colExpr(m.amount);
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        UPPER(TRIM(CAST(${s} AS VARCHAR)))              AS raw_code,
        COUNT(*)                                        AS count,
        ROUND(SUM(TRY_CAST(${amt} AS DOUBLE)),3)        AS amount
      FROM ${qc(tableName)}
      WHERE ${s} IS NOT NULL AND TRIM(CAST(${s} AS VARCHAR)) <> ''
      GROUP BY 1 ORDER BY 2 DESC LIMIT 500
    `);
    return rows.map((r) => ({
      rawCode: String(r.raw_code ?? ""),
      count: safeNum(r.count),
      amount: safeNum(r.amount),
    }));
  } catch {
    return [];
  }
}

const OPTIONAL_CHANNEL_COLS =
  /\b(ACCOUNT_LAYER_ID|ACCOUNT_GROUP_ID|SERVICE_CLASS_NAME|BRAND_CATEGORY_NAME|SALES_PERSON|CUSTOMER_MSISDN|ACCOUNT_MSISDN)\b/g;

/** Columns nulled when absent from a partial export (never strip MSISDN unless detection says it's missing). */
const LEGACY_NULL_WHEN_UNKNOWN_COLS =
  /\b(ACCOUNT_LAYER_ID|ACCOUNT_GROUP_ID|SERVICE_CLASS_NAME|BRAND_CATEGORY_NAME|SALES_PERSON|CUSTOMER_MSISDN)\b/g;

function safeCondition(cond: string, availableCols?: Set<string>): string {
  if (availableCols) {
    return cond.replace(OPTIONAL_CHANNEL_COLS, (col) =>
      availableCols.has(col.toUpperCase()) ? col : "NULL",
    );
  }
  // Canal tab tables: full daily export shape; keep ACCOUNT_MSISDN (main behavior pre-#84).
  return cond.replace(LEGACY_NULL_WHEN_UNKNOWN_COLS, "NULL");
}

function buildOverviewLeafDefinitions(): Record<string, ChannelDef[]> {
  return {
    "bill:izipay": BILL_PAYMENT_CHANNELS.slice(0, 1),
    "bill:smt": BILL_PAYMENT_CHANNELS.slice(1, 2),
    "bill:endatao": BILL_PAYMENT_CHANNELS.slice(2, 3),
    "bill:atb": BILL_PAYMENT_CHANNELS.slice(3, 4),
    "bill:kashy": BILL_PAYMENT_CHANNELS.slice(4, 5),
    "recharge:voix:fixe:ttcash": RECHARGE_VOICE_FIXED_TTCASH,
    "recharge:voix:fixe:voucher:evoucher": RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER,
    "recharge:voix:fixe:voucher:legacy": RECHARGE_VOICE_FIXED_VOUCHER_LEGACY,
    "recharge:voix:fixe:voucher:tbt": RECHARGE_VOICE_FIXED_VOUCHER_TBT,
    "recharge:voix:mobile:ttcash": RECHARGE_VOICE_MOBILE_TTCASH,
    "recharge:voix:mobile:voucher:legacy": RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY,
    "recharge:voix:mobile:voucher:tbt": RECHARGE_VOICE_MOBILE_VOUCHER_TBT,
    "recharge:voix:mobile:voucher:evoucher": RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER,
    "recharge:data:sabba": RECHARGE_DATA_SABBA,
    "recharge:data:evoucher": RECHARGE_DATA_EVOUCHER,
    "vfp:gen": DEEP_CANAL_NODE_BY_ID.get("vfp:gen")?.channels ?? [],
    "vfp:annul-gen": DEEP_CANAL_NODE_BY_ID.get("vfp:annul-gen")?.channels ?? [],
    "vfp:red": DEEP_CANAL_NODE_BY_ID.get("vfp:red")?.channels ?? [],
    "vfp:annul-red": DEEP_CANAL_NODE_BY_ID.get("vfp:annul-red")?.channels ?? [],
    "vfp:other": DEEP_CANAL_NODE_BY_ID.get("vfp:other")?.channels ?? [],
    "credit:88": CREDIT_TRANSFER.slice(0, 1),
    "credit:89": CREDIT_TRANSFER.slice(1, 2),
    "credit:111": CREDIT_TRANSFER.slice(2, 3),
    "credit:159": CREDIT_TRANSFER.slice(3, 4),
    "conv:evoucher:voix": EVOUCHER_ON_DEMAND_VOIX,
    "conv:evoucher:data": EVOUCHER_ON_DEMAND_DATA,
    "conv:batch:gen": VOUCHER_CONVERGENT_CARTE_GENERATION,
    "conv:batch:act": VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
    "conv:batch:ann": VOUCHER_CONVERGENT_CARTE_REFUND,
  };
}

export const OVERVIEW_LEAF_DEFINITIONS: Record<string, ChannelDef[]> =
  buildOverviewLeafDefinitions();

/** Re-points the overview leaves at the channels of the active spec. */
export function rebuildOverviewLeafDefinitions(): void {
  refillRecord(OVERVIEW_LEAF_DEFINITIONS, buildOverviewLeafDefinitions());
}

export async function fetchDeepHierarchyMetrics(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
  availableCols?: Set<string>,
  dateFrom?: string,
  dateTo?: string,
): Promise<Record<string, DeepHierarchyLeafStats>> {
  if (!tableName) return {};
  const sn = statusNorm(m, sm);
  const amt = colExpr(m.amount);
  const df = dateFrom && dateTo ? buildSpecDateFilter(dateFrom, dateTo, m.transactionDate) : "";

  const entries = Object.entries(OVERVIEW_LEAF_DEFINITIONS);
  if (entries.length === 0) return {};

  const leafCondition = (channels: ChannelDef[]) =>
    channels.length > 0
      ? channels.map((c) => `(${safeCondition(c.condition, availableCols)})`).join(" OR ")
      : "FALSE";

  // Compute status + leaf predicates once in a CTE. Inlining `${sn}` and each
  // channel condition into every FILTER clause blew past the Tauri IPC SQL cap
  // (~200k chars) on the telecom overview deep-hierarchy query.
  const scopedLeafCols = entries
    .map(([, channels], i) => `(${leafCondition(channels)}) AS _leaf_${i}`)
    .join(",\n    ");
  const voucherStatus = voucherPaymentStatusPredicates(
    "_sn = 'SUCCESS'",
    "_sn = 'REFUND'",
    "_brand",
  );

  const aggCols = entries
    .map(([id], i) => {
      const isVfp = id.startsWith("vfp:");
      const successStatus = isVfp ? voucherStatus.success : "_sn = 'SUCCESS'";
      const refundStatus = isVfp ? voucherStatus.annulation : "_sn = 'REFUND'";
      return `
        COUNT(*) FILTER (WHERE _leaf_${i}) AS n_${i},
        COUNT(*) FILTER (WHERE _leaf_${i} AND ${successStatus}) AS ok_${i},
        COUNT(*) FILTER (WHERE _leaf_${i} AND _sn = 'DECLINED') AS dc_${i},
        COUNT(*) FILTER (WHERE _leaf_${i} AND _sn = 'INSTANCE') AS in_${i},
        COUNT(*) FILTER (WHERE _leaf_${i} AND ${refundStatus}) AS rf_${i},
        ${isVfp ? `COUNT(*) FILTER (WHERE _leaf_${i} AND ${voucherStatus.annulationGeneration})` : "0"} AS ag_${i},
        ${isVfp ? `COUNT(*) FILTER (WHERE _leaf_${i} AND ${voucherStatus.annulationRedemption})` : "0"} AS ar_${i},
        COUNT(*) FILTER (WHERE _leaf_${i} AND _sn = 'SUBMITTED') AS sb_${i},
        ROUND(COALESCE(SUM(_amount) FILTER (WHERE _leaf_${i} AND ${successStatus}), 0), 3) AS amt_${i}`;
    })
    .join(",\n");

  try {
    const res = await runReadOnlyQuery(`
      WITH scoped AS (
        SELECT
          ${sn} AS _sn,
          TRY_CAST(BRAND_D AS INT) AS _brand,
          TRY_CAST(${amt} AS DOUBLE) AS _amount,
          ${scopedLeafCols}
        FROM ${qc(tableName)}
        WHERE 1=1 ${df}
      )
      SELECT ${aggCols}
      FROM scoped
    `);
    const row = res[0] ?? {};
    const result: Record<string, DeepHierarchyLeafStats> = {};
    for (let i = 0; i < entries.length; i++) {
      const [id] = entries[i];
      const total = safeNum(row[`n_${i}`]);
      const success = safeNum(row[`ok_${i}`]);
      const declined = safeNum(row[`dc_${i}`]);
      const instance = safeNum(row[`in_${i}`]);
      const refund = safeNum(row[`rf_${i}`]);
      const submitted = safeNum(row[`sb_${i}`]);
      const amount = safeNum(row[`amt_${i}`]);
      const avgAmount = success > 0 ? amount / success : 0;
      const successRate = total > 0 ? (success / total) * 100 : 0;
      result[id] = {
        id,
        total,
        success,
        declined,
        instance,
        refund,
        ...(id.startsWith("vfp:")
          ? {
              annulationGeneration: safeNum(row[`ag_${i}`]),
              annulationRedemption: safeNum(row[`ar_${i}`]),
            }
          : {}),
        submitted,
        amount,
        avgAmount,
        successRate,
      };
    }
    return result;
  } catch {
    return {};
  }
}

/** Amount of every transaction in the period, split by raw spec status (no channel filter). */
export interface StatusAmounts {
  total: number;
  success: number;
  refund: number;
  declined: number;
}

/**
 * Money handled in the period regardless of channel, so the Revenu screen can show how much of it
 * falls outside the spec's revenue channels, and how much was refunded or declined.
 */
export async function fetchStatusAmounts(
  tableName: string,
  dateFrom: string,
  dateTo: string,
  m?: ColumnMapping,
): Promise<StatusAmounts | null> {
  if (!tableName) return null;
  const df = buildSpecDateFilter(dateFrom, dateTo, m?.transactionDate);
  const amount = `TRY_CAST(${colExpr(m?.amount ?? "ORIGINAL_AMOUNT")} AS DOUBLE)`;
  const statusExpr = colExpr(m?.status ?? "TRANSACTION_STATUS");
  const only = (codes: string[]) =>
    `COALESCE(SUM(${amount}) FILTER (WHERE ${buildRawStatusFilterForColumn(statusExpr, codes)}), 0)`;
  try {
    const res = await runReadOnlyQuery(`
      SELECT
        COALESCE(SUM(${amount}), 0) AS total,
        ${only(SPEC_STATUS_CODES.success)} AS success,
        ${only(SPEC_STATUS_CODES.refund)} AS refund,
        ${only(SPEC_STATUS_CODES.declined)} AS declined
      FROM ${qc(tableName)}
      WHERE 1=1${df}
    `);
    const row = res[0] ?? {};
    return {
      total: safeNum(row.total),
      success: safeNum(row.success),
      refund: safeNum(row.refund),
      declined: safeNum(row.declined),
    };
  } catch {
    return null;
  }
}

export async function fetchSpecChannelStats(
  tableName: string,
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  m?: ColumnMapping,
  availableCols?: Set<string>,
  options?: FetchSpecChannelStatsOptions,
): Promise<{ rows: SpecChRow[]; total: SpecChRow; error?: string }> {
  const channelList = channels ?? [];
  if (!tableName || channelList.length === 0) {
    return {
      rows: channelList.map((ch) => ({ canal: ch.name, nombre: 0, montant: 0 })),
      total: { canal: "TOTAL (tous canaux)", nombre: 0, montant: 0 },
    };
  }
  const df = buildSpecDateFilter(dateFrom, dateTo, m?.transactionDate);
  const amountExpr = colExpr(m?.amount ?? "ORIGINAL_AMOUNT");
  const statusExpr = colExpr(m?.status ?? "TRANSACTION_STATUS");
  const amountSuccessOnly = options?.amountSuccessOnly ?? true;
  const rawSuccess = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.success);
  const rawRefund = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.refund);
  const voucherSuccess = voucherPaymentStatusPredicates(rawSuccess, rawRefund).success;
  const whereStatus = amountSuccessOnly ? rawSuccess : "1=1";
  // Single-pass conditional aggregation: one table scan with per-channel
  // COUNT/SUM FILTER columns instead of one COUNT query per channel.
  const cols = channelList
    .map((ch, i) => {
      const isVoucher = VOUCHER_FOR_PAYMENT.includes(ch) || VFP_STATUS_CHANNELS.includes(ch);
      const condition = `(${safeCondition(ch.condition, availableCols)})${amountSuccessOnly && isVoucher ? ` AND ${voucherSuccess}` : ""}`;
      return `COUNT(*) FILTER (WHERE ${condition}) AS n_${i},
         COALESCE(SUM(TRY_CAST(${amountExpr} AS DOUBLE)) FILTER (WHERE ${condition}), 0) AS m_${i}`;
    })
    .join(",\n");
  try {
    const res = await runReadOnlyQuery(`
      SELECT ${cols}
      FROM ${qc(tableName)}
      WHERE ${whereStatus}${df}
    `);
    const row = res[0] ?? {};
    const rows: SpecChRow[] = channelList.map((ch, i) => ({
      canal: ch.name,
      nombre: safeNum(row[`n_${i}`]),
      montant: safeNum(row[`m_${i}`]),
    }));
    const tn = rows.reduce((s, r) => s + r.nombre, 0);
    const tm = rows.reduce((s, r) => s + r.montant, 0);
    return {
      rows,
      total: { canal: "TOTAL (tous canaux)", nombre: tn, montant: tm },
    };
  } catch (err) {
    return {
      rows: channelList.map((ch) => ({
        canal: ch.name,
        nombre: 0,
        montant: 0,
      })),
      total: { canal: "TOTAL (tous canaux)", nombre: 0, montant: 0 },
      error: err instanceof Error ? err.message : "Échec du chargement des canaux",
    };
  }
}

export async function fetchSpecStatusStats(
  tableName: string,
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  m?: ColumnMapping,
  availableCols?: Set<string>,
  profile: "standard" | "voucherForPayment" = "standard",
): Promise<{
  rows: Array<{ status: string; nombre: number }>;
  total: { status: string; nombre: number };
}> {
  const statusExpr = colExpr(m?.status ?? "TRANSACTION_STATUS");
  const success = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.success);
  const refund = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.refund);
  const voucherStatus = voucherPaymentStatusPredicates(success, refund);
  const statusCases: ReadonlyArray<readonly [string, string]> =
    profile === "voucherForPayment"
      ? [
          [VOUCHER_PAYMENT_STATUS_LABELS.success, voucherStatus.success],
          [VOUCHER_PAYMENT_STATUS_LABELS.annulationGeneration, voucherStatus.annulationGeneration],
          [VOUCHER_PAYMENT_STATUS_LABELS.annulationRedemption, voucherStatus.annulationRedemption],
          [
            "Instance (Hold + Doubt)",
            buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.instance),
          ],
          ["Échec", buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.declined)],
        ]
      : [
          ["Réussie", success],
          ["Annulation", refund],
          [
            "Instance (Hold + Doubt)",
            buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.instance),
          ],
          ["Échec", buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.declined)],
          ["Confirmé", buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.submitted)],
        ];
  if (!tableName) {
    return {
      rows: statusCases.map(([status]) => ({ status, nombre: 0 })),
      total: { status: "TOTAL (tous Status)", nombre: 0 },
    };
  }
  const df = buildSpecDateFilter(dateFrom, dateTo, m?.transactionDate);
  // Channel scope (within the already date-filtered set), kept WITHOUT a leading
  // AND so it can be reused both as a per-status FILTER suffix and as the
  // grand-total FILTER predicate.
  const channelScope =
    channels.length > 0
      ? `(${channels.map((ch) => `(${safeCondition(ch.condition, availableCols)})`).join(" OR ")})`
      : "";
  // Single-pass: one scan with a COUNT FILTER per status case instead of
  // one COUNT query (and one full scan) per status.
  const scopeClause = channelScope ? ` AND ${channelScope}` : "";
  const statusCols = statusCases
    .map(([, filter], i) => `COUNT(*) FILTER (WHERE (${filter})${scopeClause}) AS n_${i}`)
    .join(",\n");
  // TOTAL includes every status in scope (including unmapped raw codes).
  const totalCol = channelScope
    ? `COUNT(*) FILTER (WHERE ${channelScope}) AS total_all`
    : `COUNT(*) AS total_all`;
  try {
    const res = await runReadOnlyQuery(`
      SELECT
        ${statusCols},
        ${totalCol}
      FROM ${qc(tableName)}
      WHERE 1=1${df}
    `);
    const row = res[0] ?? {};
    const rows = statusCases.map(([label], i) => ({
      status: label,
      nombre: safeNum(row[`n_${i}`]),
    }));
    return {
      rows,
      total: { status: "TOTAL (tous Status)", nombre: safeNum(row.total_all) },
    };
  } catch (err) {
    console.error("[fetchSpecStatusStats] Error:", err);
    return { rows: [], total: { status: "TOTAL (tous Status)", nombre: 0 } };
  }
}

/** Per-canal × per-status breakdown in a single table scan. */
export async function fetchSpecCanalStatusMatrix(
  tableName: string,
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  m?: ColumnMapping,
  availableCols?: Set<string>,
  profile: "standard" | "voucherForPayment" | "mixed" = "standard",
): Promise<SpecChStatusRow[]> {
  const channelList = channels ?? [];
  const isVfpChannel = (channel: ChannelDef) =>
    profile === "voucherForPayment" ||
    (profile === "mixed" &&
      (VFP_STATUS_CHANNELS.includes(channel) || VOUCHER_FOR_PAYMENT.includes(channel)));
  if (!tableName || channelList.length === 0) {
    return channelList.map((ch) => ({
      canal: ch.name,
      réussie: 0,
      annulation: 0,
      ...(isVfpChannel(ch) ? { annulationGeneration: 0, annulationRedemption: 0 } : {}),
      instance: 0,
      échec: 0,
      total: 0,
    }));
  }
  const df = buildSpecDateFilter(dateFrom, dateTo, m?.transactionDate);
  const statusExpr = colExpr(m?.status ?? "TRANSACTION_STATUS");
  const okF = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.success);
  const anF = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.refund);
  const inF = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.instance);
  const dcF = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.declined);
  const voucherStatus = voucherPaymentStatusPredicates(okF, anF);
  const successPredicate = `((NOT is_vfp AND (${okF})) OR (is_vfp AND ${voucherStatus.success}))`;

  // Expand each transaction into its matching channels once, then aggregate
  // statuses by channel index. The index preserves channels with equal names.
  const matches = channelList
    .map(
      (ch, i) =>
        `(${i}, (${safeCondition(ch.condition, availableCols)}), ${isVfpChannel(ch) ? "TRUE" : "FALSE"})`,
    )
    .join(",\n");

  const res = await runReadOnlyQuery(`
    SELECT channel_index,
      COUNT(*) FILTER (WHERE ${successPredicate}) AS ok_count,
      COUNT(*) FILTER (WHERE (NOT is_vfp AND (${anF})) OR (is_vfp AND ${voucherStatus.annulation})) AS an_count,
      COUNT(*) FILTER (WHERE is_vfp AND ${voucherStatus.annulationGeneration}) AS gen_cancel_count,
      COUNT(*) FILTER (WHERE is_vfp AND ${voucherStatus.annulationRedemption}) AS red_cancel_count,
      COUNT(*) FILTER (WHERE ${inF}) AS in_count,
      COUNT(*) FILTER (WHERE ${dcF}) AS dc_count,
      COUNT(*) AS total_count
    FROM ${qc(tableName)}
    CROSS JOIN LATERAL (VALUES ${matches}) AS channel(channel_index, matches, is_vfp)
    WHERE matches${df}
    GROUP BY channel_index
  `);
  const byIndex = new Map(res.map((row) => [safeNum(row.channel_index), row]));
  return channelList.map((ch, i) => {
    const row = byIndex.get(i) ?? {};
    const annulationGeneration = safeNum(row.gen_cancel_count);
    const annulationRedemption = safeNum(row.red_cancel_count);
    return {
      canal: ch.name,
      réussie: safeNum(row.ok_count),
      annulation: isVfpChannel(ch)
        ? annulationGeneration + annulationRedemption
        : safeNum(row.an_count),
      ...(isVfpChannel(ch) ? { annulationGeneration, annulationRedemption } : {}),
      instance: safeNum(row.in_count),
      échec: safeNum(row.dc_count),
      total: safeNum(row.total_count),
    };
  });
}

export async function fetchSpecUnitAmountStats(
  tableName: string,
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  m?: ColumnMapping,
  availableCols?: Set<string>,
): Promise<{
  rows: Array<{ unitAmount: string; nombre: number; montant: number }>;
  total: { unitAmount: string; nombre: number; montant: number };
}> {
  if (!tableName) {
    return {
      rows: [],
      total: { unitAmount: "TOTAL", nombre: 0, montant: 0 },
    };
  }
  const df = buildSpecDateFilter(dateFrom, dateTo, m?.transactionDate);
  const amountExpr = colExpr(m?.amount ?? "ORIGINAL_AMOUNT");
  const statusExpr = colExpr(m?.status ?? "TRANSACTION_STATUS");
  // Voucher Convergent (Brand 166 / 163 / 167): successful transactions only for amounts.
  const successFilter = buildRawStatusFilterForColumn(statusExpr, SPEC_STATUS_CODES.success);
  const scope =
    channels.length > 0
      ? `AND (${channels.map((ch) => `(${safeCondition(ch.condition, availableCols)})`).join(" OR ")})`
      : "";
  try {
    const rows = await runReadOnlyQuery(`
      SELECT
        CAST(TRY_CAST(${amountExpr} AS DOUBLE) AS VARCHAR) AS unit_amount,
        COUNT(*) AS n,
        COALESCE(SUM(TRY_CAST(${amountExpr} AS DOUBLE)), 0) AS m
      FROM ${qc(tableName)}
      WHERE ${successFilter} ${scope}${df}
      GROUP BY 1
      ORDER BY TRY_CAST(unit_amount AS DOUBLE)
    `);
    const mapped = rows.map((r) => ({
      unitAmount: String(r.unit_amount ?? "0"),
      nombre: safeNum(r.n),
      montant: safeNum(r.m),
    }));
    return {
      rows: mapped,
      total: {
        unitAmount: "TOTAL",
        nombre: mapped.reduce((sum, row) => sum + row.nombre, 0),
        montant: mapped.reduce((sum, row) => sum + row.montant, 0),
      },
    };
  } catch (err) {
    console.error("[fetchSpecUnitAmountStats] Error:", err);
    return {
      rows: [],
      total: { unitAmount: "TOTAL", nombre: 0, montant: 0 },
    };
  }
}

function dimensionExpr(columnName: string, availableCols: Set<string>): string {
  if (!availableCols.has(columnName.toUpperCase())) {
    return "''";
  }
  return `COALESCE(TRIM(CAST(${qc(columnName)} AS VARCHAR)), '')`;
}

export async function fetchUnclassifiedCanalCombos(
  tableName: string,
  m: ColumnMapping,
): Promise<UnclassifiedCanalCombo[]> {
  try {
    const availableCols = await detectAvailableColumns(tableName);
    const colSet = new Set(availableCols.map((c) => String(c).toUpperCase()));
    const canal = canalCaseExpr(m, colSet);
    const brandD = dimensionExpr("BRAND_D", colSet);
    const layer = dimensionExpr("ACCOUNT_LAYER_ID", colSet);
    const group = dimensionExpr("ACCOUNT_GROUP_ID", colSet);
    const msisdn = dimensionExpr("ACCOUNT_MSISDN", colSet);

    const rows = await runReadOnlyQuery(`
      SELECT
        ${brandD} AS brand_d,
        ${layer} AS account_layer_id,
        ${group} AS account_group_id,
        ${msisdn} AS account_msisdn,
        COUNT(*)::BIGINT AS total
      FROM (
        SELECT *, ${canal} AS _canal
        FROM ${qc(tableName)}
      ) classified
      WHERE classified._canal = 'Other'
      GROUP BY 1, 2, 3, 4
      HAVING COUNT(*) > 0
      ORDER BY total DESC
      LIMIT 200
    `);

    return rows.map((r) => ({
      brandD: String(r.brand_d ?? ""),
      accountLayerId: String(r.account_layer_id ?? ""),
      accountGroupId: String(r.account_group_id ?? ""),
      accountMsisdn: String(r.account_msisdn ?? ""),
      total: safeNum(r.total),
    }));
  } catch {
    return [];
  }
}

/** Volume matched by one spec channel in a dataset. */
export interface SpecChannelCount {
  name: string;
  total: number;
  success: number;
  amount: number;
}

/**
 * Counts, in one scan, the rows each spec channel matches (all statuses and
 * successful only, with the successful amount), keyed by spec section id.
 */
export async function fetchSpecChannelCounts(
  tableName: string,
  m: ColumnMapping,
  sections: readonly { id: string; channels: readonly TelecomChannelSpec[] }[],
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): Promise<{ total: number; sections: Record<string, SpecChannelCount[]> }> {
  const entries = sections.flatMap((section) =>
    section.channels.map((channel) => ({ sectionId: section.id, channel })),
  );
  if (!tableName || entries.length === 0) {
    return { total: 0, sections: {} };
  }
  const availableCols = new Set(
    (await detectAvailableColumns(tableName)).map((c) => String(c).toUpperCase()),
  );
  const flags = entries
    .map(
      ({ channel }, i) =>
        `COALESCE(${safeCondition(compileChannelCondition(channel), availableCols)}, FALSE) AS _c_${i}`,
    )
    .join(",\n          ");
  const aggregates = entries
    .map(
      (_, i) => `COUNT(*) FILTER (WHERE _c_${i}) AS n_${i},
        COUNT(*) FILTER (WHERE _c_${i} AND _sn = 'SUCCESS') AS ok_${i},
        ROUND(COALESCE(SUM(_amount) FILTER (WHERE _c_${i} AND _sn = 'SUCCESS'), 0), 3) AS amt_${i}`,
    )
    .join(",\n        ");
  const rows = await runReadOnlyQuery(`
    WITH scoped AS (
      SELECT
        ${statusNorm(m, sm)} AS _sn,
        TRY_CAST(${colExpr(m.amount)} AS DOUBLE) AS _amount,
        ${flags}
      FROM ${qc(tableName)}
    )
    SELECT COUNT(*) AS total_rows, ${aggregates}
    FROM scoped
  `);
  const row = rows[0] ?? {};
  const bySection: Record<string, SpecChannelCount[]> = {};
  entries.forEach(({ sectionId, channel }, i) => {
    const counts = bySection[sectionId] ?? [];
    counts.push({
      name: channel.name,
      total: safeNum(row[`n_${i}`]),
      success: safeNum(row[`ok_${i}`]),
      amount: safeNum(row[`amt_${i}`]),
    });
    bySection[sectionId] = counts;
  });
  return { total: safeNum(row.total_rows), sections: bySection };
}

export async function runCustomKPIExpr(tableName: string, sqlExpr: string): Promise<number> {
  try {
    const rows = await runReadOnlyQuery(`SELECT (${sqlExpr}) AS val FROM ${qc(tableName)} LIMIT 1`);
    return safeNum(rows[0]?.val);
  } catch (err) {
    console.error("[runCustomKPIExpr] Error:", err);
    throw err;
  }
}

// ─── Enrichment helpers ───────────────────────────────────────────────────────

/** Returns the enriched view name for a given base table. */
export function enrichedViewName(tableName: string): string {
  return `${tableName}_enriched`;
}

/** Returns the daily pre-aggregated table name. */
export function dailyAggTableName(tableName: string): string {
  return `${tableName}_daily`;
}

/**
 * Materialize an enriched TABLE with pre-computed status, canal, date/hour/day,
 * and amount columns. Downstream aggregate queries reference this physical table
 * (pre-typed integer/double/varchar columns) instead of rebuilding the heavy
 * status/canal CASE + TRY_STRPTIME date parsing on every tab switch.
 *
 * This is the single biggest perf win in the telecom plan (sec 2.1): the
 * enriched layer used to be a VIEW, so every KPI/period/canal/hourly query
 * re-evaluated `statusNorm` (long CASE), `canalCaseExpr` (10-branch CASE), and
 * date/hour parsing over the FULL table. Materializing it once per enrichment
 * fingerprint turns those into a columnar scan over already-typed columns.
 */
export async function createTelecomEnrichedView(
  tableName: string,
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): Promise<void> {
  const viewName = enrichedViewName(tableName);
  const sn = statusNorm(m, sm);
  const amt = colExpr(m.amount);
  const pms = colExpr(m.processingTimeMs);
  const id = colExpr(m.msisdn);
  const ec = colExpr(m.errorCode);

  const cn = canalCaseExpr(m);

  // Materialized TABLE (not VIEW): the derived columns are computed once and
  // stored physically so every aggregate downstream scans typed columns with
  // no per-row string/date re-parsing. Keeping `*` preserves the raw columns the
  // Raw Data grid + drill-down panels read directly from the enriched source.
  await runReadOnlyQuery(`
    CREATE OR REPLACE TABLE ${qc(viewName)} AS
    SELECT
      *,
      ${sn}                              AS _status_norm,
      ${cn}                              AS _canal,
      ${transactionDateExpr(m.transactionDate)} AS _txn_date,
      ${transactionHourExpr(m.transactionDate)} AS _txn_hour,
      DATE_TRUNC('day', ${transactionDateExpr(m.transactionDate)}) AS _txn_day,
      TRY_CAST(${amt} AS DOUBLE)         AS _amount,
      TRY_CAST(${pms} AS DOUBLE)         AS _proc_ms,
      CAST(${id} AS VARCHAR)             AS _customer_id,
      CAST(${ec} AS VARCHAR)             AS _error_code
    FROM ${qc(tableName)}
  `);
}

export async function ensureTelecomEnrichedView(
  _tableName: string,
  _m: ColumnMapping,
  _sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): Promise<boolean> {
  // The renderer DuckDB channel is read-only BY DESIGN (it rejects every
  // CREATE/DROP/... — see src-tauri/src/duckdb_engine.rs:assertReadOnlySql and the
  // data-transform CTE compiler). `createTelecomEnrichedView` issues a
  // `CREATE OR REPLACE TABLE`, so it could NEVER succeed: it failed on every
  // single call, never cached, and re-fired the rejected write on every KPI /
  // canal / period / hourly poll — spamming the main process with errors while
  // the inline-CTE fallback below silently did the real work.
  //
  // We therefore skip the impossible materialization and always use the inline
  // fallback. Re-materializing for the perf win requires a *sanctioned* internal
  // write IPC (a trusted main-process channel that only allows `<table>_enriched`
  // / `_daily` derived tables); until that exists, correctness via the fallback
  // beats a hot error loop. `createTelecomEnrichedView` is retained for that
  // future write path.
  return false;
}

/**
 * Create (or replace) a pre-aggregated daily summary table.
 * KPI queries can hit this tiny table instead of the full dataset.
 */
export async function createTelecomDailyAgg(tableName: string): Promise<void> {
  const viewName = enrichedViewName(tableName);
  const aggTable = dailyAggTableName(tableName);

  await runReadOnlyQuery(`
    CREATE OR REPLACE TABLE ${qc(aggTable)} AS
    SELECT
      _txn_day                                       AS day,
      _canal                                         AS canal,
      _status_norm                                   AS status,
      COUNT(*)                                       AS cnt,
      SUM(_amount)                                   AS amount,
      AVG(_proc_ms)                                  AS avg_proc_ms,
      APPROX_COUNT_DISTINCT(_customer_id)            AS unique_customers
    FROM ${qc(viewName)}
    GROUP BY _txn_day, _canal, _status_norm
  `);
}
