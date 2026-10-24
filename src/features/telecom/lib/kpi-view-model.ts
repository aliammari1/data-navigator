import { fmtDuration, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import type { KPISummary } from "@/features/telecom/types";

export function presentExecutiveChargeAbonnesCard(kpi: KPISummary) {
  const hour = Number.isFinite(kpi.peakHour)
    ? Math.max(0, Math.min(23, Math.trunc(kpi.peakHour)))
    : 0;
  return {
    peakHourBadge: `Pic ${String(hour).padStart(2, "0")}h00`,
    uniqueCustomersLabel: fmtN(kpi.uniqueCustomers),
    processingLabel: kpi.avgProcessingMs > 0 ? fmtDuration(kpi.avgProcessingMs) : "Non mesuré",
  };
}

export function kpiDeclinedSharePercent(kpi: KPISummary): number {
  return calculateSuccessRate(kpi.declinedCount, kpi.totalTransactions);
}

export function presentKpiStatusStackSegments(kpi: KPISummary) {
  const total = Math.max(1, kpi.totalTransactions);
  const widthPct = (count: number) => (count / total) * 100;
  return [
    {
      className: "bg-emerald-500/80",
      widthPct: widthPct(kpi.successCount),
      title: `Succès: ${fmtN(kpi.successCount)} (${fmtPct(kpi.successRate)})`,
    },
    {
      className: "bg-rose-500/80",
      widthPct: widthPct(kpi.declinedCount),
      title: `Échec: ${fmtN(kpi.declinedCount)}`,
    },
    {
      className: "bg-amber-500/80",
      widthPct: widthPct(kpi.instanceCount),
      title: `Instance: ${fmtN(kpi.instanceCount)}`,
    },
    {
      className: "bg-violet-500/80",
      widthPct: widthPct(kpi.refundCount),
      title: `Annulation: ${fmtN(kpi.refundCount)}`,
    },
    {
      className: "bg-blue-500/80",
      widthPct: widthPct(kpi.submittedCount),
      title: `Confirmé: ${fmtN(kpi.submittedCount)}`,
    },
  ];
}
