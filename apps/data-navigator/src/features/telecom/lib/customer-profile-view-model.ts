import { fmtAmount, fmtN, fmtPct, safeNum } from "@/features/telecom/lib/format";
import {
  SPEC_STATUS_CODES,
  STATUS_AUTO_SEMANTIC_BY_CODE,
} from "@/features/telecom/lib/status-definitions";
import { kpiHeaderSuccessRateClass } from "@/features/telecom/lib/status-presentation";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import type { ColumnMapping, CustomerProfileData } from "@/features/telecom/types";

export function customerProfileCards(profile: CustomerProfileData) {
  const successRate = calculateSuccessRate(profile.success, profile.total);
  return [
    {
      label: "Transactions",
      value: fmtN(profile.total),
      color: "text-indigo-600 dark:text-indigo-400",
      bg: "bg-indigo-500/10 border-indigo-500/20",
    },
    {
      label: "Taux de succès",
      value: fmtPct(successRate),
      color: kpiHeaderSuccessRateClass(successRate),
      bg: "bg-emerald-500/10 border-emerald-500/20",
    },
    {
      label: "Montant total",
      value: `${fmtAmount(profile.totalAmount)} DT`,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10 border-emerald-500/20",
    },
    {
      label: "Montant moyen",
      value: `${fmtAmount(profile.avgAmount)} DT`,
      color: "text-violet-600 dark:text-violet-400",
      bg: "bg-violet-500/10 border-violet-500/20",
    },
  ];
}

export function customerStatusSegments(profile: CustomerProfileData) {
  return [
    { label: "Succès", value: profile.success, color: "#a6e3a1" },
    { label: "Échecs", value: profile.declined, color: "#f38ba8" },
    {
      label: "Autres",
      value: profile.total - profile.success - profile.declined,
      color: "#89dceb",
    },
  ].map((segment) => ({
    ...segment,
    percentage: calculateSuccessRate(segment.value, profile.total),
    percentageLabel:
      profile.total > 0 ? fmtPct(calculateSuccessRate(segment.value, profile.total)) : "—",
  }));
}

export function customerTransactionRows(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  page: number,
  pageSize: number,
) {
  return rows.slice(page * pageSize, (page + 1) * pageSize).map((row, index) => {
    const status = String(row[mapping.status] ?? "");
    const statusCode = status.trim().toUpperCase();
    const semantic =
      STATUS_AUTO_SEMANTIC_BY_CODE[statusCode] ??
      (SPEC_STATUS_CODES.success.includes(statusCode) ? "success" : undefined) ??
      (SPEC_STATUS_CODES.declined.includes(statusCode) ? "declined" : undefined);
    return {
      key: String(
        row[mapping.transactionId] ??
          row[mapping.msisdn] ??
          row[mapping.transactionDate] ??
          `row-${index}`,
      ),
      date: String(row[mapping.transactionDate] ?? "").slice(0, 16),
      status,
      semantic,
      amount: fmtAmount(safeNum(row[mapping.amount])),
      canal: String(row[mapping.canal] ?? row[mapping.serviceCode] ?? "—"),
    };
  });
}
