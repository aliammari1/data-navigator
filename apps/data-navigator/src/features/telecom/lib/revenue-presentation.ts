import { REVENUE_GROUPS } from "@/features/telecom/lib/revenue-groups";
import {
  successRateBarClass,
  successRateTextClass,
} from "@/features/telecom/lib/status-presentation";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import type { CanalSummary } from "@/features/telecom/types";

export function revenueGroupRows(canals: CanalSummary[]) {
  return Object.entries(REVENUE_GROUPS).map(([group, { keys }]) => {
    const matching = canals.filter((canal) => keys.includes(canal.key));
    const total = matching.reduce((sum, canal) => sum + canal.total, 0);
    const success = matching.reduce((sum, canal) => sum + canal.success, 0);
    return {
      group,
      total,
      success,
      amount: matching.reduce((sum, canal) => sum + canal.amount, 0),
      successRate: calculateSuccessRate(success, total),
    };
  });
}

export function revenuePieSegments(canals: CanalSummary[]) {
  return Object.entries(REVENUE_GROUPS)
    .map(([name, { keys, color }]) => ({
      name,
      value: canals
        .filter((canal) => keys.includes(canal.key))
        .reduce((sum, canal) => sum + canal.amount, 0),
      color,
    }))
    .filter((group) => group.value > 0)
    .sort((a, b) => b.value - a.value);
}

export function overviewRevenueGroups(canals: CanalSummary[]) {
  return revenueGroupRows(canals).map((row) => ({
    name: row.group,
    color: REVENUE_GROUPS[row.group].color,
    total: row.total,
    success: row.success,
    amount: row.amount,
    rate: row.successRate,
  }));
}

export function presentOverviewRevenueGroupCards(groups: ReturnType<typeof overviewRevenueGroups>) {
  return groups.map((group) => ({
    ...group,
    rateTextClass: successRateTextClass(group.rate),
    rateBarClass: successRateBarClass(group.rate),
    barWidthPct: Math.min(group.rate, 100),
  }));
}
