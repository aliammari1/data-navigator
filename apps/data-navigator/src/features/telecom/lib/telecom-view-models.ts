import {
  CHART_PALETTE,
  resolveCanalStyleByMatchedLabel,
} from "@/features/telecom/lib/canal-config";
import type { ChannelGroup } from "@/features/telecom/lib/canal-groups";
import { buildDailyTrendOption } from "@/features/telecom/lib/chart-options";
import { movingAverage } from "@/features/telecom/lib/format";
import type { SpecChRow } from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import { slaSuccessRateTextClass } from "@/features/telecom/lib/status-presentation";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import type { DailyTrendRow, HourlyRow, ServiceCodeRow } from "@/features/telecom/types";

export function canalDetectionModel(rows: ServiceCodeRow[]) {
  const grouped: Record<string, ServiceCodeRow[]> = {};
  for (const row of rows) {
    const group = grouped[row.matchedCanal] ?? [];
    group.push(row);
    grouped[row.matchedCanal] = group;
  }
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const otherRows = grouped.Other ?? [];
  const otherTotal = otherRows.reduce((sum, row) => sum + row.count, 0);
  const canalOrder = Object.keys(grouped).filter((key) => key !== "Other");
  const subtotal = (key: string) => (grouped[key] ?? []).reduce((sum, row) => sum + row.count, 0);

  return {
    grouped,
    total,
    otherRows,
    otherTotal,
    matchedPct: calculateSuccessRate(total - otherTotal, total),
    canalOrder,
    subtotal,
    canalSections: canalOrder.map((canal) => {
      const items = grouped[canal] ?? [];
      const style = resolveCanalStyleByMatchedLabel(canal);
      return {
        canal,
        items,
        count: subtotal(canal),
        style,
        rows: items.map((r) => ({
          row: r,
          max: items[0]?.count ?? 1,
          codeClass: style?.textClass ?? "text-muted-foreground",
          barColor: style?.barClass ?? "bg-muted",
        })),
      };
    }),
  };
}

export async function groupSummaryModel(
  groups: ChannelGroup[],
  dateFrom: string,
  dateTo: string,
  fetchStats: (
    channels: ChannelDef[],
    from: string,
    to: string,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>,
) {
  const data = await Promise.all(
    groups
      .filter((group) => group.channels.length > 0)
      .map(async (group, index) => {
        const result = await fetchStats(group.channels, dateFrom, dateTo);
        return {
          label: group.label,
          nombre: result.total.nombre ?? 0,
          montant: result.total.montant ?? 0,
          color: group.color ?? CHART_PALETTE[index % CHART_PALETTE.length],
        };
      }),
  );
  const totalN = data.reduce((sum, row) => sum + row.nombre, 0);
  const maxN = Math.max(...data.map((row) => row.nombre), 1);
  return {
    data: data.map((row) => ({
      ...row,
      percentage: calculateSuccessRate(row.nombre, totalN),
      width: calculateSuccessRate(row.nombre, maxN),
    })),
    totalN,
    totalM: data.reduce((sum, row) => sum + row.montant, 0),
    useDonut: groups.length <= 5,
  };
}

export function dailyTrendModel(data: DailyTrendRow[]) {
  if (data.length < 2) return null;
  const labels = data.map((row) => row.day.slice(5));
  const rates = data.map((row) => +calculateSuccessRate(row.success, row.total).toFixed(1));
  const totals = data.map((row) => row.total);
  const window = Math.min(3, totals.length);
  const averages = window >= 2 ? movingAverage(totals, window) : [];
  const series: (number | null)[] = [...Array(window - 1).fill(null), ...averages];
  const totalTx = data.reduce((sum, row) => sum + row.total, 0);
  const totalSuccess = data.reduce((sum, row) => sum + row.success, 0);
  const avgRate = calculateSuccessRate(totalSuccess, totalTx);
  return {
    data,
    totalTx,
    avgRate,
    avgRateClass: slaSuccessRateTextClass(avgRate),
    option: buildDailyTrendOption(data, labels, rates, series, averages),
  };
}

export function timeTravelSummary(
  hourly: HourlyRow[],
  selectedHour: number | null,
  totalTransactions: number,
) {
  const peak = hourly.length
    ? hourly.reduce((best, row) => (row.total > best.total ? row : best))
    : null;
  const selectedRow =
    selectedHour === null ? null : hourly.find((row) => row.hour === selectedHour);
  return {
    peak,
    selectedRow,
    selectedTotal: selectedHour === null ? totalTransactions : (selectedRow?.total ?? 0),
    quickHours: [9, 13, ...(peak && ![9, 13, 20].includes(peak.hour) ? [peak.hour] : []), 20],
    periodLabel:
      selectedHour === null
        ? "Jour complet"
        : `${selectedHour.toString().padStart(2, "0")}:00–${selectedHour.toString().padStart(2, "0")}:59`,
    selectedSuccessRate: selectedRow
      ? calculateSuccessRate(selectedRow.success, selectedRow.total)
      : 0,
  };
}

export function sumHourlyTransactions(hourly: HourlyRow[]): number {
  return hourly.reduce((total, row) => total + row.total, 0);
}

export function filterReplayDates(
  replayDates: string[],
  search: string,
  formatDate: (date: string) => string,
): string[] {
  if (!search.trim()) return replayDates;
  const q = search.toLowerCase();
  return replayDates.filter((date) => {
    const formatted = formatDate(date).toLowerCase();
    return date.toLowerCase().includes(q) || formatted.includes(q);
  });
}

export function chartHeightForRows(rowCount: number, rowHeight = 28, padding = 24, min = 160) {
  return Math.max(rowCount * rowHeight + padding, min);
}

export function successGaugeGeometry(rate: number, size = 80) {
  const r = size * 0.35;
  const circ = 2 * Math.PI * r;
  const dash = (rate / 100) * circ * 0.75;
  const stroke = rate >= 95 ? "#10b981" : rate >= 80 ? "#f59e0b" : "#ef4444";
  const cx = size / 2;
  const cy = size / 2;
  return {
    r,
    circ,
    dash,
    stroke,
    cx,
    cy,
    valueFontSize: size * 0.165,
    labelFontSize: size * 0.1,
    labelYOffset: size * 0.195,
  };
}
