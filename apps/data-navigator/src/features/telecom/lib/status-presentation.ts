import { CheckCircle2, Clock, RefreshCw, Send, XCircle } from "lucide-react";
import type React from "react";
import { chartTheme } from "@/features/telecom/lib/chart-options";
import { fmtN } from "@/features/telecom/lib/format";
import type { SubStatusRow } from "@/features/telecom/lib/period-queries";
import type { SpecChStatusRow } from "@/features/telecom/lib/queries";
import { normalizeStatusCode } from "@/features/telecom/lib/sql";
import {
  STATUS_PRESENTATION,
  VOUCHER_PAYMENT_STATUS_LABELS,
} from "@/features/telecom/lib/status-definitions";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import type { SpecStatusResult, StatusMapping } from "@/features/telecom/types";

export const SUB_STATUS_PARENT_META: Record<
  string,
  { label: string; icon: React.ElementType; color: string; bg: string }
> = {
  SUCCESS: {
    label: STATUS_PRESENTATION.success.label,
    icon: CheckCircle2,
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25",
  },
  INSTANCE: {
    label: "Instance (Hold + Doubt)",
    icon: Clock,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25",
  },
  REFUND: {
    label: "Annulation (Refund)",
    icon: RefreshCw,
    color: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-50 dark:bg-violet-500/10 border-violet-200 dark:border-violet-500/25",
  },
  DECLINED: {
    label: STATUS_PRESENTATION.declined.label,
    icon: XCircle,
    color: "text-red-600 dark:text-red-400",
    bg: "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/25",
  },
  SUBMITTED: {
    label: STATUS_PRESENTATION.submitted.label,
    icon: Send,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/25",
  },
};

export const SPEC_STATUS_VISUALS: Record<string, { text: string; dot: string; chart: string }> = {
  [STATUS_PRESENTATION.success.label]: {
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
    chart: STATUS_PRESENTATION.success.color,
  },
  [STATUS_PRESENTATION.refund.label]: {
    text: "text-sky-600 dark:text-sky-400",
    dot: "bg-sky-500",
    chart: "#0284c7",
  },
  [VOUCHER_PAYMENT_STATUS_LABELS.annulationGeneration]: {
    text: "text-sky-600 dark:text-sky-400",
    dot: "bg-sky-500",
    chart: "#0284c7",
  },
  [VOUCHER_PAYMENT_STATUS_LABELS.annulationRedemption]: {
    text: "text-violet-600 dark:text-violet-400",
    dot: "bg-violet-500",
    chart: "#8b5cf6",
  },
  "Instance (Hold + Doubt)": {
    text: "text-orange-600 dark:text-orange-400",
    dot: "bg-orange-500",
    chart: STATUS_PRESENTATION.instance.color,
  },
  [STATUS_PRESENTATION.declined.label]: {
    text: "text-red-600 dark:text-red-400",
    dot: "bg-red-500",
    chart: STATUS_PRESENTATION.declined.color,
  },
  [STATUS_PRESENTATION.submitted.label]: {
    text: "text-blue-600 dark:text-blue-400",
    dot: "bg-blue-500",
    chart: STATUS_PRESENTATION.submitted.color,
  },
};

export function specStatusPresentation(result: SpecStatusResult | null) {
  const rows = result?.rows ?? [];
  const total = result?.total;
  const totalValue = total?.nombre ?? rows.reduce((sum, row) => sum + row.nombre, 0);
  const success = rows.find((row) => row.status === STATUS_PRESENTATION.success.label)?.nombre ?? 0;
  return { rows, total, successRate: calculateSuccessRate(success, totalValue).toFixed(1) };
}

export function specStatusTableViewModel(result: SpecStatusResult | null) {
  const { rows, total, successRate } = specStatusPresentation(result);
  const rateNum = Number.parseFloat(successRate) || 0;
  const presentedRows = rows.map((row) => ({
    ...row,
    textClass: SPEC_STATUS_VISUALS[row.status]?.text ?? "text-foreground",
    dotClass: SPEC_STATUS_VISUALS[row.status]?.dot ?? "bg-muted-foreground",
  }));
  return {
    rows: presentedRows,
    total,
    successRate,
    statusDonutOption: buildSpecStatusDonutOption(rows, successRate),
    rateNum,
  };
}

export interface CancellationCounts {
  total: number;
  refund?: number;
  annulation?: number;
  annulationGeneration?: number;
  annulationRedemption?: number;
}

export interface CancellationSegment {
  key: "annulation" | "annulationGeneration" | "annulationRedemption";
  label: string;
  count: number;
  percentage: number;
}

/** Split a product's cancellation count into non-overlapping display rows. */
export function getCancellationSegments(counts: CancellationCounts): CancellationSegment[] {
  const generation = counts.annulationGeneration ?? 0;
  const redemption = counts.annulationRedemption ?? 0;
  const generic = Math.max(0, (counts.refund ?? counts.annulation ?? 0) - generation - redemption);
  const percentage = (count: number) => (counts.total > 0 ? (count / counts.total) * 100 : 0);
  const hasSplit =
    counts.annulationGeneration !== undefined || counts.annulationRedemption !== undefined;
  const rows: CancellationSegment[] = [];

  if (!hasSplit || generic > 0) {
    rows.push({
      key: "annulation",
      label: "Annulation",
      count: generic,
      percentage: percentage(generic),
    });
  }
  if (hasSplit) {
    rows.push({
      key: "annulationGeneration",
      label: VOUCHER_PAYMENT_STATUS_LABELS.annulationGeneration,
      count: generation,
      percentage: percentage(generation),
    });
    rows.push({
      key: "annulationRedemption",
      label: VOUCHER_PAYMENT_STATUS_LABELS.annulationRedemption,
      count: redemption,
      percentage: percentage(redemption),
    });
  }

  return rows;
}

export const STANDARD_STATUS_COLUMNS = [
  {
    key: "réussie",
    label: STATUS_PRESENTATION.success.label,
    icon: "✓",
    color: "text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "annulation",
    label: STATUS_PRESENTATION.refund.label,
    icon: "↩",
    color: "text-sky-600 dark:text-sky-400",
  },
  {
    key: "instance",
    label: STATUS_PRESENTATION.instance.label,
    icon: "⏳",
    color: "text-orange-600 dark:text-orange-400",
  },
  {
    key: "échec",
    label: STATUS_PRESENTATION.declined.label,
    icon: "✗",
    color: "text-red-600 dark:text-red-400",
  },
] as const;

export const VOUCHER_STATUS_COLUMNS = [
  STANDARD_STATUS_COLUMNS[0],
  {
    key: "annulationGeneration",
    label: VOUCHER_PAYMENT_STATUS_LABELS.annulationGeneration,
    icon: "↩",
    color: "text-sky-600 dark:text-sky-400",
  },
  {
    key: "annulationRedemption",
    label: VOUCHER_PAYMENT_STATUS_LABELS.annulationRedemption,
    icon: "↩",
    color: "text-violet-600 dark:text-violet-400",
  },
  STANDARD_STATUS_COLUMNS[2],
  STANDARD_STATUS_COLUMNS[3],
] as const;

export function statusColumnsForRows(rows: SpecChStatusRow[] | null) {
  return rows?.some(
    (row) => row.annulationGeneration !== undefined || row.annulationRedemption !== undefined,
  )
    ? VOUCHER_STATUS_COLUMNS
    : STANDARD_STATUS_COLUMNS;
}

export function sumSpecStatusRows(rows: SpecChStatusRow[]) {
  return rows.reduce(
    (total, row) => ({
      réussie: total.réussie + row.réussie,
      annulation: total.annulation + row.annulation,
      annulationGeneration: total.annulationGeneration + (row.annulationGeneration ?? 0),
      annulationRedemption: total.annulationRedemption + (row.annulationRedemption ?? 0),
      instance: total.instance + row.instance,
      échec: total.échec + row.échec,
      total: total.total + row.total,
    }),
    {
      réussie: 0,
      annulation: 0,
      annulationGeneration: 0,
      annulationRedemption: 0,
      instance: 0,
      échec: 0,
      total: 0,
    },
  );
}
export function subStatusPresentation(rows: SubStatusRow[]) {
  const grouped = new Map<string, SubStatusRow[]>();
  const totals: Record<string, { n: number; amt: number }> = {};
  for (const row of rows) {
    const group = grouped.get(row.parent) ?? [];
    group.push(row);
    grouped.set(row.parent, group);
    const current = totals[row.parent] ?? { n: 0, amt: 0 };
    current.n += row.count;
    current.amt += row.amount;
    totals[row.parent] = current;
  }
  for (const group of grouped.values()) group.sort((a, b) => b.count - a.count);
  return { grouped, totals };
}

/** Product SLA target (overview ribbon, compliance badges). */
export const TELECOM_SLA_TARGET = 95;
export const TELECOM_SLA_WARNING = 80;

const SUCCESS_RATE_TEXT_CLASS = {
  high: "text-emerald-600 dark:text-emerald-400",
  mid: "text-amber-600 dark:text-amber-400",
  low: "text-red-600 dark:text-red-400",
} as const;

/** Shared success-rate tone for tables and leaderboards (90 / 70 thresholds). */
export function successRateTextClass(rate: number): string {
  if (rate >= 90) return SUCCESS_RATE_TEXT_CLASS.high;
  if (rate >= 70) return SUCCESS_RATE_TEXT_CLASS.mid;
  return SUCCESS_RATE_TEXT_CLASS.low;
}

/** Product overview table and SLA badges (95 / 80 thresholds). */
export function slaSuccessRateTextClass(rate: number): string {
  if (rate >= TELECOM_SLA_TARGET) return SUCCESS_RATE_TEXT_CLASS.high;
  if (rate >= TELECOM_SLA_WARNING) return SUCCESS_RATE_TEXT_CLASS.mid;
  return SUCCESS_RATE_TEXT_CLASS.low;
}

export function slaSuccessRateBadgeClass(rate: number): string {
  if (rate >= TELECOM_SLA_TARGET) return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
  if (rate >= TELECOM_SLA_WARNING) return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
  return "bg-rose-500/15 text-rose-500";
}

export function slaBenchmarkTextClass(rate: number): string {
  return rate >= TELECOM_SLA_TARGET ? "text-emerald-500" : "text-rose-500";
}

export function slaComplianceLabel(rate: number): { text: string; className: string } {
  if (rate >= TELECOM_SLA_TARGET) {
    return { text: "✓ Conforme", className: "text-emerald-500 font-bold" };
  }
  return {
    text: `-${(TELECOM_SLA_TARGET - rate).toFixed(1)} pt sous SLA`,
    className: "text-rose-500 font-bold",
  };
}

/** KPI chip in report header (90 threshold, amber below). */
export function kpiHeaderSuccessRateClass(rate: number): string {
  return rate >= 90 ? SUCCESS_RATE_TEXT_CLASS.high : SUCCESS_RATE_TEXT_CLASS.mid;
}

export function successRateBarClass(rate: number): string {
  if (rate >= 90) return "bg-emerald-500";
  if (rate >= 70) return "bg-amber-500";
  return "bg-red-500";
}

export function buildSpecStatusDonutOption(
  rows: Array<{ status: string; nombre: number }>,
  successRate: string,
) {
  if (!rows.length) return null;
  const t = chartTheme();
  const slices = rows
    .filter((row) => row.nombre > 0)
    .map((row) => ({
      name: row.status,
      value: row.nombre,
      color: SPEC_STATUS_VISUALS[row.status]?.chart ?? t.primary,
    }));
  if (!slices.length) return null;

  return {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "item",
      backgroundColor: t.tooltipBg,
      borderColor: t.tooltipBorder,
      textStyle: { color: t.tooltipText, fontSize: 11 },
      formatter: (p: { name: string; value: number; percent: number }) => {
        return `<b>${p.name}</b><br/>Volume : <b>${fmtN(p.value)}</b> (${p.percent.toFixed(1)}%)`;
      },
    },
    legend: {
      orient: "horizontal",
      bottom: 0,
      textStyle: { color: t.legendText, fontSize: 10 },
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 10,
    },
    series: [
      {
        name: "Statut",
        type: "pie",
        radius: ["46%", "70%"],
        center: ["50%", "44%"],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 4,
          borderColor: t.pieBorder,
          borderWidth: 2,
        },
        label: {
          show: true,
          position: "center",
          formatter: `{val|${successRate}%}\n{lbl|Réussie}`,
          rich: {
            val: {
              fontSize: 15,
              fontWeight: "bold",
              color: t.success,
              lineHeight: 20,
            },
            lbl: {
              fontSize: 9,
              color: t.axisDim,
            },
          },
        },
        data: slices.map((slice) => ({
          name: slice.name,
          value: slice.value,
          itemStyle: { color: slice.color },
        })),
      },
    ],
  };
}

export type StatusBadgeIconKey =
  | "SUCCESS"
  | "DECLINED"
  | "INSTANCE"
  | "REFUND"
  | "SUBMITTED"
  | "OTHER";

const STATUS_BADGE_CLASS: Record<StatusBadgeIconKey, string> = {
  SUCCESS:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  DECLINED:
    "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30",
  INSTANCE:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  REFUND:
    "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
  SUBMITTED:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  OTHER: "bg-muted/30 text-muted-foreground border-border",
};

export function presentStatusBadge(status: string, mapping?: StatusMapping[]) {
  const raw = (status ?? "").toUpperCase();
  const code = mapping ? normalizeStatusCode(raw, mapping) : raw;
  const key = (code in STATUS_BADGE_CLASS ? code : "OTHER") as StatusBadgeIconKey;
  return {
    code,
    raw,
    iconKey: key,
    className: STATUS_BADGE_CLASS[key],
    title: raw && raw !== code ? `Code brut: ${raw}` : undefined,
  };
}
