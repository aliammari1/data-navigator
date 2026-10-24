import { DEEP_CANAL_HIERARCHY } from "@/features/telecom/lib/canal-hierarchy";
import { clamp, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { REVENUE_GROUPS } from "@/features/telecom/lib/revenue-groups";
import { slaSuccessRateTextClass } from "@/features/telecom/lib/status-presentation";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import type { HourlyRow, KPISummary, OperatorRow } from "@/features/telecom/types";

export type AccountSortKey =
  | "name"
  | "accountName"
  | "total"
  | "success"
  | "failures"
  | "rate"
  | "amount";

export type AccountRankingRow = Pick<OperatorRow, "total" | "success" | "amount"> & {
  name: string;
  accountName?: string;
  failures: number;
  rate: number;
};

export type PresentedAccountRankingRow = AccountRankingRow & {
  successRateClass: string;
  progressValue: number;
};

export function toAccountRankingRows(rows: OperatorRow[]): AccountRankingRow[] {
  return rows.map((row) => ({
    name: row.operator,
    accountName: row.accountName,
    total: row.total,
    success: row.success,
    amount: row.amount,
    failures: row.total - row.success,
    rate: calculateSuccessRate(row.success, row.total),
  }));
}

export function sortAccountRanking(
  rows: AccountRankingRow[],
  key: AccountSortKey,
  direction: "asc" | "desc",
  limit: number,
): PresentedAccountRankingRow[] {
  return presentAccountRankingRows(
    [...rows]
      .sort((a, b) => {
        const x = a[key] ?? "";
        const y = b[key] ?? "";
        const order =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), "fr", { numeric: true });
        return direction === "asc" ? order : -order;
      })
      .slice(0, limit),
  );
}

export function presentAccountRankingRows(rows: AccountRankingRow[]): PresentedAccountRankingRow[] {
  return rows.map((row) => ({
    ...row,
    successRateClass: slaSuccessRateTextClass(row.rate),
    progressValue: clamp(row.rate, 0, 100),
  }));
}

export function selectAnalysisChannels(
  groupName: string,
  l3Id: string,
  l4Id: string,
  l5Id: string,
  detailIndex: number | null,
) {
  const section = DEEP_CANAL_HIERARCHY.find((item) => item.label === groupName);
  const l3Children = section?.children ?? [];
  const nodeL3 = l3Id === "all" ? undefined : l3Children.find((item) => item.id === l3Id);
  const l4Children = nodeL3?.children ?? [];
  const nodeL4 = l4Id === "all" ? undefined : l4Children.find((item) => item.id === l4Id);
  const l5Children = nodeL4?.children ?? [];
  const nodeL5 = l5Id === "all" ? undefined : l5Children.find((item) => item.id === l5Id);
  const activeNode = nodeL5 ?? nodeL4 ?? nodeL3 ?? section;
  const detailChannels =
    activeNode && activeNode.channels.length > 1 && !activeNode.children?.length
      ? activeNode.channels
      : undefined;
  const subchannels =
    detailIndex !== null && detailChannels?.[detailIndex]
      ? [detailChannels[detailIndex]]
      : activeNode && activeNode !== section
        ? activeNode.channels
        : undefined;
  return {
    group: REVENUE_GROUPS[groupName],
    section,
    l3Children,
    l4Children,
    l5Children,
    nodeL3,
    nodeL4,
    nodeL5,
    activeNode,
    detailChannels,
    subchannels,
  };
}

export function buildHourlyHighlights(hourly: HourlyRow[], kpi: KPISummary) {
  const empty: HourlyRow = { hour: 0, total: 0, success: 0, declined: 0, amount: 0 };
  const peak = hourly.reduce(
    (best, row) => (row.total > best.total ? row : best),
    hourly[0] ?? empty,
  );
  const quiet = hourly
    .filter((row) => row.total > 0)
    .reduce((best, row) => (row.total < best.total ? row : best), peak);
  const worst = hourly.reduce(
    (best, row) =>
      calculateSuccessRate(row.declined, row.total) >
      calculateSuccessRate(best.declined, best.total)
        ? row
        : best,
    hourly[0] ?? empty,
  );
  return [
    {
      label: "Heure de Pointe",
      val: `${String(peak.hour).padStart(2, "0")}:00`,
      sub: `${fmtN(peak.total)} tx · ${fmtPct(calculateSuccessRate(peak.total, Math.max(1, kpi.totalTransactions)))} du quotidien`,
      color:
        "border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/20 dark:bg-indigo-500/5 dark:text-indigo-400",
    },
    {
      label: "Heure Calme",
      val: `${String(quiet.hour).padStart(2, "0")}:00`,
      sub: `${fmtN(quiet.total)} tx`,
      color:
        "border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/20 dark:bg-emerald-500/5 dark:text-emerald-400",
    },
    {
      label: "Pire Heure d'Échec",
      val: `${String(worst.hour).padStart(2, "0")}:00`,
      sub:
        worst.total > 0
          ? `${fmtPct(calculateSuccessRate(worst.declined, worst.total))} taux d'échec`
          : "—",
      color:
        "border-red-200 bg-red-50 text-red-600 dark:border-red-500/20 dark:bg-red-500/5 dark:text-red-400",
    },
  ];
}
