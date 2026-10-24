"use client";

import { Activity, BarChart2, CheckCircle2, Clock, Layers, TrendingUp } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type DashboardCardItem } from "@/features/telecom/components/draggable-auto-grid";
import {
  ChartPinButton,
  ExportToggle,
} from "@/features/telecom/components/overview-tab-dashboard-parts";
import { Section } from "@/features/telecom/components/section";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

const ChartSkeleton = ({ h = "h-48" }: { h?: string }) => (
  <div className={`${h} rounded-xl bg-muted/40 animate-pulse`} />
);

const AmountPieChart = dynamic(
  () =>
    import("@/features/telecom/components/amount-pie-chart").then((m) => ({
      default: m.AmountPieChart,
    })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const CanalShareChart = dynamic(
  () =>
    import("@/features/telecom/components/canal-share-chart").then((m) => ({
      default: m.CanalShareChart,
    })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const DailyTrendChart = dynamic(
  () =>
    import("@/features/telecom/components/daily-trend-chart").then((m) => ({
      default: m.DailyTrendChart,
    })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const HourlyChart = dynamic(
  () =>
    import("@/features/telecom/components/hourly-chart").then((m) => ({ default: m.HourlyChart })),
  { ssr: false, loading: () => <ChartSkeleton h="h-56" /> },
);

const StatusDonut = dynamic(
  () =>
    import("@/features/telecom/components/status-donut").then((m) => ({ default: m.StatusDonut })),
  { ssr: false, loading: () => <ChartSkeleton h="h-32" /> },
);

const SuccessRateTrendChart = dynamic(
  () =>
    import("@/features/telecom/components/success-rate-trend-chart").then((m) => ({
      default: m.SuccessRateTrendChart,
    })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

export function useOverviewTabDefaultCards({
  statusLegendRows,
  effectiveKpi,
  effectiveCanals,
  effectiveStatusData,
  selectedOverviewSections,
  toggleOverviewSection,
  hourly,
  canalTableRows,
  declinedShareLabel: _declinedShareLabel,
  fetchDailyTrend,
  m,
}: {
  statusLegendRows: ReturnType<
    typeof import("@/features/telecom/hooks/use-overview-tab-presentation").useOverviewTabPresentation
  >["statusLegendRows"];
  effectiveKpi: Types.KPISummary | null;
  effectiveCanals: Types.CanalSummary[];
  effectiveStatusData: Types.StatusRow[];
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  hourly: Types.HourlyRow[];
  canalTableRows: ReturnType<
    typeof import("@/features/telecom/hooks/use-overview-tab-presentation").useOverviewTabPresentation
  >["canalTableRows"];
  declinedShareLabel?: string;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  m: Types.ColumnMapping;
}) {
  return useMemo<DashboardCardItem[]>(
    () => [
      {
        id: "status",
        size: "sm",
        node: (
          <Section
            title="Répartition des Statuts"
            icon={<Activity className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="status-donut" label="Répartition des statuts" />
                <ExportToggle
                  checked={selectedOverviewSections.has("status")}
                  onToggle={() => toggleOverviewSection("status")}
                />
              </>
            }
          >
            <StatusDonut data={effectiveStatusData} total={effectiveKpi?.totalTransactions ?? 0} />

            <div className="mt-3 space-y-1.5">
              {statusLegendRows.map((s) => (
                <div key={s.status} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-none"
                      style={{ background: s.color }}
                    />
                    <span className="text-xs text-muted-foreground">{s.status}</span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-muted-foreground tabular-nums">{fmtN(s.count)}</span>
                    <span className="text-muted-foreground tabular-nums w-12 text-right">
                      {fmtPct(s.sharePercent)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        ),
      },
      {
        id: "hourly",
        size: "lg",
        node: (
          <Section
            title="Distribution Horaire des Transactions"
            icon={<Clock className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="hourly-bar" label="Distribution horaire" />
                <ExportToggle
                  checked={selectedOverviewSections.has("hourly")}
                  onToggle={() => toggleOverviewSection("hourly")}
                />
              </>
            }
          >
            <HourlyChart data={hourly} />
          </Section>
        ),
      },
      {
        id: "canal-share",
        size: "md",
        node: (
          <Section
            title="Part des Transactions par Groupe"
            icon={<Layers className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="channels" label="Part par groupe" />
                <ExportToggle
                  checked={selectedOverviewSections.has("canalShare")}
                  onToggle={() => toggleOverviewSection("canalShare")}
                />
              </>
            }
          >
            <CanalShareChart canals={effectiveCanals} />
          </Section>
        ),
      },
      {
        id: "canal-amount",
        size: "md",
        node: (
          <Section
            title="Montant par groupe"
            icon={<TrendingUp className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="revenue-group" label="Revenu par groupe" />
                <ExportToggle
                  checked={selectedOverviewSections.has("canalAmount")}
                  onToggle={() => toggleOverviewSection("canalAmount")}
                />
              </>
            }
          >
            <AmountPieChart canals={effectiveCanals} />
          </Section>
        ),
      },
      {
        id: "success-rate",
        size: "full",
        node: (
          <Section
            title="Taux de Réussite par Groupe"
            icon={<CheckCircle2 className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="success-rate" label="Taux de réussite par groupe" />
                <ExportToggle
                  checked={selectedOverviewSections.has("successRate")}
                  onToggle={() => toggleOverviewSection("successRate")}
                />
              </>
            }
          >
            <SuccessRateTrendChart canals={effectiveCanals} />
          </Section>
        ),
      },
      {
        id: "canal-table",
        size: "full",
        node: (
          <Section
            title="Indicateurs par produit"
            icon={<BarChart2 className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="mini-report" label="Résumé par produit" />
                <ExportToggle
                  checked={selectedOverviewSections.has("canalTable")}
                  onToggle={() => toggleOverviewSection("canalTable")}
                />
              </>
            }
          >
            <div className="overflow-x-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border">
                    {[
                      "Product",
                      "Total",
                      "Réussie",
                      "Échec",
                      "Instance",
                      "Annulation",
                      "Confirmé",
                      "Taux",
                      "Montant (TND)",
                      "Moy (TND)",
                      "Part",
                    ].map((h) => (
                      <TableHead
                        key={h}
                        className="px-3 py-2.5 text-left text-[10px] uppercase tracking-wide text-muted-foreground font-semibold whitespace-nowrap"
                      >
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {canalTableRows.map((c) => {
                    const Icon = c.icon;
                    return (
                      <TableRow
                        key={c.key}
                        className="border-b border-border hover:bg-muted/40 transition-colors"
                      >
                        <TableCell className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <Icon className={cn("w-3.5 h-3.5 flex-none", c.iconColorClass)} />
                            <span className="text-foreground font-medium whitespace-nowrap">
                              {c.shortLabel}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-foreground font-semibold tabular-nums">
                          {fmtN(c.total)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {fmtN(c.success)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-red-600 dark:text-red-400 tabular-nums">
                          {fmtN(c.declined)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-amber-600 dark:text-amber-400 tabular-nums">
                          {fmtN(c.instance)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-violet-600 dark:text-violet-400 tabular-nums">
                          {fmtN(c.refund)}
                          {c.showVfpCancellationSplit && (
                            <div className="mt-1 space-y-0.5 text-[10px] font-normal leading-tight">
                              <div>Suite génération : {fmtN(c.annulationGeneration)}</div>
                              <div>Suite Redemption : {fmtN(c.annulationRedemption)}</div>
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-blue-600 dark:text-blue-400 tabular-nums">
                          {fmtN(c.submitted)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5">
                          <span className={cn("font-bold tabular-nums", c.successRateClass)}>
                            {fmtPct(c.successRate)}
                          </span>
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-foreground tabular-nums">
                          {fmtAmount(c.amount)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-muted-foreground tabular-nums">
                          {fmtAmount(c.avgAmount)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-muted-foreground tabular-nums">
                          {fmtPct(c.share)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Section>
        ),
      },
      {
        id: "daily-trend",
        size: "full",
        node: (
          <Section
            title="Évolution quotidienne"
            icon={<TrendingUp className="w-4 h-4" />}
            action={
              <>
                <ChartPinButton type="daily-trend" label="Tendance journalière" />
                <ExportToggle
                  checked={selectedOverviewSections.has("dailyTrend")}
                  onToggle={() => toggleOverviewSection("dailyTrend")}
                />
              </>
            }
          >
            <DailyTrendChart fetchDailyTrend={fetchDailyTrend} m={m} />
          </Section>
        ),
      },
    ],
    [
      statusLegendRows,
      effectiveKpi,
      effectiveCanals,
      effectiveStatusData,
      selectedOverviewSections,
      toggleOverviewSection,
      hourly,
      canalTableRows,
      fetchDailyTrend,
      m,
    ],
  );
}
