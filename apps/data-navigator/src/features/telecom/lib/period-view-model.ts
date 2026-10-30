import { fmtAmount, fmtCompact, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type { BrandRow, PeriodKPI, TopAccountRow } from "@/features/telecom/lib/period-queries";
import { successRateTextClass } from "@/features/telecom/lib/status-presentation";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";

export interface DateRange {
  from: string;
  to: string;
}

/** Period picker value (YYYY-MM-DD range). */
export type PeriodValue = DateRange;

function dateNDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export function defaultPeriod(): PeriodValue {
  return { from: dateNDaysAgo(7), to: dateNDaysAgo(0) };
}

export function previousPeriod(a: DateRange): DateRange {
  const from = new Date(a.from);
  const to = new Date(a.to);
  const days = Math.max(0, Math.round((to.getTime() - from.getTime()) / 86400000));
  const priorTo = new Date(from);
  priorTo.setDate(priorTo.getDate() - 1);
  const priorFrom = new Date(priorTo);
  priorFrom.setDate(priorFrom.getDate() - days);
  return { from: priorFrom.toISOString().slice(0, 10), to: priorTo.toISOString().slice(0, 10) };
}

export function initialAvailablePeriod(days: string[]): DateRange | null {
  if (!days.length) return null;
  return { from: days[Math.min(days.length - 1, 6)], to: days[0] };
}

export type PeriodCardKey =
  | "total"
  | "success"
  | "declined"
  | "refund"
  | "submitted"
  | "amount"
  | "uniqueCustomers"
  | "uniqueAccounts"
  | "uniqueBrands"
  | "instance"
  | "avgAmount";

export function periodCardValues(
  kpi: PeriodKPI,
): Record<PeriodCardKey, { value: string; sub?: string }> {
  return {
    total: { value: fmtCompact(kpi.total), sub: fmtN(kpi.total) },
    success: { value: fmtPct(kpi.successRate), sub: `${fmtCompact(kpi.success)} tx` },
    declined: {
      value: fmtCompact(kpi.declined),
      sub: fmtPct(calculateSuccessRate(kpi.declined, kpi.total)),
    },
    refund: { value: fmtCompact(kpi.refund) },
    submitted: { value: fmtCompact(kpi.submitted) },
    amount: { value: fmtCompact(kpi.amount), sub: `${fmtAmount(kpi.amount)} TND` },
    uniqueCustomers: { value: fmtN(kpi.uniqueCustomers) },
    uniqueAccounts: { value: fmtN(kpi.uniqueAccounts) },
    uniqueBrands: { value: fmtN(kpi.uniqueBrands) },
    instance: {
      value: fmtCompact(kpi.instance),
      sub: fmtPct(calculateSuccessRate(kpi.instance, kpi.total)),
    },
    avgAmount: { value: fmtAmount(kpi.avgAmount) },
  };
}

export interface PeriodComparisonRow {
  label: string;
  a: string;
  b: string;
  delta: number;
  invert?: boolean;
  isPoints?: boolean;
}

function relativeDelta(a: number, b: number): number {
  if (b === 0) return a === 0 ? 0 : 100;
  return ((a - b) / b) * 100;
}

export function periodComparisonRows(
  a: PeriodKPI | null,
  b: PeriodKPI | null,
): PeriodComparisonRow[] {
  if (!a || !b) return [];
  const specs: Array<{
    label: string;
    key: keyof PeriodKPI;
    format: (value: number) => string;
    invert?: boolean;
    isPoints?: boolean;
  }> = [
    { label: "Total transactions", key: "total", format: fmtN },
    { label: "Réussies", key: "success", format: fmtN },
    { label: "Échec", key: "declined", format: fmtN, invert: true },
    { label: "Annulation", key: "refund", format: fmtN, invert: true },
    { label: "Instance", key: "instance", format: fmtN, invert: true },
    { label: "Taux réussite", key: "successRate", format: fmtPct, isPoints: true },
    { label: "Montant (TND)", key: "amount", format: fmtAmount },
    { label: "Montant moyen", key: "avgAmount", format: fmtAmount },
    { label: "Abonnés uniques", key: "uniqueCustomers", format: fmtN },
  ];
  return specs.map((spec) => ({
    label: spec.label,
    a: spec.format(a[spec.key]),
    b: spec.format(b[spec.key]),
    delta: spec.isPoints ? a[spec.key] - b[spec.key] : relativeDelta(a[spec.key], b[spec.key]),
    invert: spec.invert,
    isPoints: spec.isPoints,
  }));
}

export function deltaTone(value: number, invert = false): "positive" | "negative" | "neutral" {
  if (value === 0) return "neutral";
  return value > 0 !== invert ? "positive" : "negative";
}

const DELTA_TONE_CLASS = {
  positive:
    "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25",
  negative:
    "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/25",
  neutral: "text-muted-foreground bg-muted border-border",
} as const;

export function presentDeltaBadge(
  value: number,
  invert = false,
  isPoints = false,
): {
  tone: "positive" | "negative" | "neutral";
  className: string;
  label: string;
  direction: "up" | "down" | "flat";
} {
  const tone = deltaTone(value, invert);
  const direction = value > 0 ? "up" : value < 0 ? "down" : "flat";
  const label = `${value > 0 ? "+" : ""}${Math.abs(value).toFixed(1)}${isPoints ? " pts" : "%"}`;
  return { tone, className: DELTA_TONE_CLASS[tone], label, direction };
}

export function shiftPeriodDays(a: DateRange, daysBack: number): DateRange {
  const from = new Date(a.from);
  const to = new Date(a.to);
  const durationDays = Math.max(0, Math.round((to.getTime() - from.getTime()) / 86400000));
  const newFrom = new Date(from);
  newFrom.setDate(newFrom.getDate() - daysBack);
  const newTo = new Date(newFrom);
  newTo.setDate(newTo.getDate() + durationDays);
  return {
    from: newFrom.toISOString().slice(0, 10),
    to: newTo.toISOString().slice(0, 10),
  };
}

export function previousMonthPeriod(a: DateRange): DateRange {
  return shiftPeriodDays(a, 30);
}

export function previousYearPeriod(a: DateRange): DateRange {
  return shiftPeriodDays(a, 365);
}

export interface ExecutivePeriodKpi {
  key: string;
  title: string;
  valueA: string;
  valueB: string;
  deltaBadge: {
    tone: "positive" | "negative" | "neutral";
    className: string;
    label: string;
    direction: "up" | "down" | "flat";
  };
}

export function presentPeriodExecutiveKpis(
  a: PeriodKPI | null,
  b: PeriodKPI | null,
): ExecutivePeriodKpi[] {
  if (!a || !b) return [];

  const volDelta = relativeDelta(a.total, b.total);
  const revDelta = relativeDelta(a.amount, b.amount);
  const succDelta = a.successRate - b.successRate;
  const failDelta = relativeDelta(a.declined, b.declined);

  return [
    {
      key: "volume",
      title: "Volume Total",
      valueA: fmtN(a.total),
      valueB: fmtN(b.total),
      deltaBadge: presentDeltaBadge(volDelta, false, false),
    },
    {
      key: "amount",
      title: "Chiffre d'Affaires",
      valueA: `${fmtAmount(a.amount)} TND`,
      valueB: `${fmtAmount(b.amount)} TND`,
      deltaBadge: presentDeltaBadge(revDelta, false, false),
    },
    {
      key: "successRate",
      title: "Taux de Succès",
      valueA: fmtPct(a.successRate),
      valueB: fmtPct(b.successRate),
      deltaBadge: presentDeltaBadge(succDelta, false, true),
    },
    {
      key: "declined",
      title: "Transactions Refusées",
      valueA: fmtN(a.declined),
      valueB: fmtN(b.declined),
      deltaBadge: presentDeltaBadge(failDelta, true, false),
    },
  ];
}

export function presentPeriodComparisonTable(a: PeriodKPI | null, b: PeriodKPI | null) {
  return periodComparisonRows(a, b).map((row) => ({
    ...row,
    deltaBadge: presentDeltaBadge(row.delta, row.invert, row.isPoints),
  }));
}

export function presentTopAccountRows(rows: TopAccountRow[], by: "amount" | "count") {
  const max = rows[0] ? (by === "amount" ? rows[0].amount : rows[0].total) : 1;
  return rows.map((row, index) => {
    const value = by === "amount" ? row.amount : row.total;
    const barWidthPct = max > 0 ? (value / max) * 100 : 0;
    return {
      ...row,
      rank: index + 1,
      barWidthPct,
      successRateClass: successRateTextClass(row.successRate),
    };
  });
}

export function presentBrandBreakdownRows(rows: BrandRow[]) {
  return rows.map((row) => ({
    ...row,
    successRateClass: successRateTextClass(row.successRate),
  }));
}
