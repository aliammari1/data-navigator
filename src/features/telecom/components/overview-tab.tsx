"use client";

import {
  Activity,
  CheckCircle2,
  Clock,
  LayoutGrid,
  Network,
  RefreshCw,
  Table2,
  XCircle,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { memo } from "react";
import { useOptionalTelecomReportRuntime } from "@/features/telecom/hooks/telecom-report-runtime-context";
import { useOverviewTabCardOrder } from "@/features/telecom/hooks/use-overview-tab-card-order";
import { useOverviewTabDefaultCards } from "@/features/telecom/hooks/use-overview-tab-default-cards";
import { useOverviewTabDisplayMode } from "@/features/telecom/hooks/use-overview-tab-display-mode";
import { useOverviewTabPresentation } from "@/features/telecom/hooks/use-overview-tab-presentation";
import { useOverviewTabWidgetCards } from "@/features/telecom/hooks/use-overview-tab-widget-cards";
import { fmtAmount, fmtDuration, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { AlertBanner } from "./alert-banner";
import { AnimCounter } from "./anim-counter";
import { DraggableAutoGrid } from "./draggable-auto-grid";
import { OverviewFlow } from "./overview-flow";
import { OverviewScorecard } from "./overview-scorecard";
import { ExportToggle, PinnableKpiCard } from "./overview-tab-dashboard-parts";
import { OverviewFlowShimmer, OverviewScorecardShimmer } from "./overview-tab-shimmer";

export const OverviewTab = memo(function OverviewTab({
  kpi,
  canals,
  hourly,
  statusData,
  m,
  selectedKpis,
  toggleKpi,
  selectedOverviewSections,
  toggleOverviewSection,
  fetchDailyTrend,
  leafStats,
  loading,
}: {
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  m: Types.ColumnMapping;
  selectedKpis: Set<keyof Types.KPISummary>;
  toggleKpi: (key: keyof Types.KPISummary) => void;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
  loading?: boolean;
}) {
  const runtime = useOptionalTelecomReportRuntime();
  const isLoading =
    loading ??
    (runtime
      ? runtime.replayLoading || !runtime.dashboardLoaded || runtime.overviewAnalyticsLoading
      : false);

  const { displayMode, setDisplayMode } = useOverviewTabDisplayMode();

  const effectiveKpi = kpi;
  const effectiveCanals = canals;
  const effectiveStatusData = statusData;

  const { revenueGroupData, statusLegendRows, canalTableRows, declinedShareLabel } =
    useOverviewTabPresentation(effectiveKpi, effectiveCanals, effectiveStatusData);

  const defaultCards = useOverviewTabDefaultCards({
    statusLegendRows,
    effectiveKpi,
    effectiveCanals,
    effectiveStatusData,
    selectedOverviewSections,
    toggleOverviewSection,
    hourly,
    canalTableRows,
    declinedShareLabel,
    fetchDailyTrend,
    m,
  });

  const widgetCards = useOverviewTabWidgetCards();
  const { cards, persistCardOrder } = useOverviewTabCardOrder(defaultCards, widgetCards);

  return (
    <div className="space-y-6">
      {kpi && <AlertBanner kpi={effectiveKpi ?? kpi} canals={effectiveCanals} />}

      {/* Journey Mode Selector */}
      <div className="flex flex-col gap-4 border-b border-border pb-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Vue d'ensemble</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {displayMode === "scorecard"
              ? "Les indicateurs essentiels et les canaux à surveiller en un coup d'œil."
              : displayMode === "flow"
                ? "Explorez les flux de transactions, du groupe jusqu'aux sous-canaux."
                : "Organisez les indicateurs et les graphiques selon votre analyse."}
          </p>
        </div>

        <div
          className="inline-flex max-w-full self-start overflow-x-auto rounded-xl border border-border bg-card p-1 text-xs shadow-2xs xl:self-auto"
          role="group"
          aria-label="Présentation du rapport"
        >
          <button
            type="button"
            onClick={() => setDisplayMode("scorecard")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-all",
              displayMode === "scorecard"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
            )}
          >
            <Table2 className="size-3.5" />
            Synthèse
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode("flow")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-all",
              displayMode === "flow"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
            )}
          >
            <Network className="size-3.5" />
            Flux
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode("modular")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-all",
              displayMode === "modular"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
            )}
          >
            <LayoutGrid className="size-3.5" />
            Tableaux
          </button>
        </div>
      </div>

      {isLoading ? (
        displayMode === "flow" ? (
          <OverviewFlowShimmer />
        ) : displayMode === "scorecard" ? (
          <OverviewScorecardShimmer />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-2xl border border-border/60 bg-muted/30"
              />
            ))}
          </div>
        )
      ) : displayMode === "scorecard" ? (
        <OverviewScorecard
          kpi={effectiveKpi}
          canals={effectiveCanals}
          hourly={hourly}
          statusData={effectiveStatusData}
          m={m}
          selectedOverviewSections={selectedOverviewSections}
          toggleOverviewSection={toggleOverviewSection}
          fetchDailyTrend={fetchDailyTrend}
          leafStats={leafStats}
        />
      ) : displayMode === "flow" ? (
        <OverviewFlow
          kpi={effectiveKpi}
          canals={effectiveCanals}
          hourly={hourly}
          statusData={effectiveStatusData}
          m={m}
          selectedOverviewSections={selectedOverviewSections}
          toggleOverviewSection={toggleOverviewSection}
          fetchDailyTrend={fetchDailyTrend}
          leafStats={leafStats}
        />
      ) : (
        <>
          {effectiveKpi ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <PinnableKpiCard
                label="Transactions Totales"
                delay={0}
                value={<AnimCounter value={effectiveKpi.totalTransactions} />}
                sub="volume total traité"
                icon={<Zap className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />}
                color="border-indigo-200 dark:border-indigo-500/30 bg-linear-to-br from-indigo-50 to-white dark:from-indigo-500/10 dark:to-transparent"
                size="lg"
                kpiKey="totalTransactions"
                selected={selectedKpis.has("totalTransactions")}
                onToggle={() => toggleKpi("totalTransactions")}
              />

              <PinnableKpiCard
                label="Réussies"
                delay={0.06}
                value={<AnimCounter value={effectiveKpi.successCount} />}
                sub={`${fmtPct(effectiveKpi.successRate)} taux de réussite`}
                icon={<CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />}
                color="border-emerald-200 dark:border-emerald-500/30 bg-linear-to-br from-emerald-50 to-white dark:from-emerald-500/10 dark:to-transparent"
                size="lg"
                kpiKey="successCount"
                selected={selectedKpis.has("successCount")}
                onToggle={() => toggleKpi("successCount")}
              />

              <PinnableKpiCard
                label="Échec (Refusé)"
                delay={0.12}
                value={<AnimCounter value={effectiveKpi.declinedCount} />}
                sub={`${declinedShareLabel} du total`}
                icon={<XCircle className="w-4 h-4 text-red-500 dark:text-red-400" />}
                color="border-red-200 dark:border-red-500/30 bg-linear-to-br from-red-50 to-white dark:from-red-500/10 dark:to-transparent"
                size="lg"
                kpiKey="declinedCount"
                selected={selectedKpis.has("declinedCount")}
                onToggle={() => toggleKpi("declinedCount")}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={`overview-skeleton-${i}`}
                  className="rounded-2xl border border-muted p-4 space-y-3 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 w-20 rounded bg-muted" />
                    <div className="w-7 h-7 rounded-xl bg-muted" />
                  </div>
                  <div className="h-7 w-24 rounded bg-muted" />
                  <div className="h-2.5 w-16 rounded bg-muted" />
                </div>
              ))}
            </div>
          )}

          {effectiveKpi ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <PinnableKpiCard
                label="Instance"
                delay={0.22}
                value={<AnimCounter value={effectiveKpi.instanceCount} />}
                icon={<Clock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />}
                color="border-amber-200/80 dark:border-amber-500/20 bg-amber-50/60 dark:bg-amber-500/5"
                size="sm"
                kpiKey="instanceCount"
                selected={selectedKpis.has("instanceCount")}
                onToggle={() => toggleKpi("instanceCount")}
              />

              <PinnableKpiCard
                label="Annulation (Remboursement)"
                delay={0.26}
                value={<AnimCounter value={effectiveKpi.refundCount} />}
                icon={<RefreshCw className="w-3.5 h-3.5 text-violet-500 dark:text-violet-400" />}
                color="border-violet-200/80 dark:border-violet-500/20 bg-violet-50/60 dark:bg-violet-500/5"
                size="sm"
                kpiKey="refundCount"
                selected={selectedKpis.has("refundCount")}
                onToggle={() => toggleKpi("refundCount")}
              />

              <PinnableKpiCard
                label="Confirmé"
                delay={0.3}
                value={<AnimCounter value={effectiveKpi.submittedCount} />}
                icon={<CheckCircle2 className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />}
                color="border-blue-200/80 dark:border-blue-500/20 bg-blue-50/60 dark:bg-blue-500/5"
                size="sm"
                kpiKey="submittedCount"
                selected={selectedKpis.has("submittedCount")}
                onToggle={() => toggleKpi("submittedCount")}
              />

              <PinnableKpiCard
                label="Abonnés uniques"
                delay={0.34}
                value={<AnimCounter value={effectiveKpi.uniqueCustomers} />}
                icon={<Activity className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />}
                color="border-sky-200/80 dark:border-sky-500/20 bg-sky-50/60 dark:bg-sky-500/5"
                size="sm"
                kpiKey="uniqueCustomers"
                selected={selectedKpis.has("uniqueCustomers")}
                onToggle={() => toggleKpi("uniqueCustomers")}
              />

              <PinnableKpiCard
                label="Traitement moy."
                delay={0.38}
                value={fmtDuration(effectiveKpi.avgProcessingMs)}
                sub={`Heure de pointe ${effectiveKpi.peakHour}:00`}
                icon={<Zap className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400" />}
                color="border-cyan-200/80 dark:border-cyan-500/20 bg-cyan-50/60 dark:bg-cyan-500/5"
                size="sm"
                kpiKey="avgProcessingMs"
                selected={selectedKpis.has("avgProcessingMs")}
                onToggle={() => toggleKpi("avgProcessingMs")}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={`kpi-skeleton-${i}`}
                  className="rounded-2xl border border-muted p-4 space-y-2 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-2.5 w-14 rounded bg-muted" />
                    <div className="w-5 h-5 rounded-lg bg-muted" />
                  </div>
                  <div className="h-5 w-16 rounded bg-muted" />
                </div>
              ))}
            </div>
          )}

          {effectiveCanals.length > 0 && (
            <motion.div
              className="grid grid-cols-2 lg:grid-cols-5 gap-3"
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: {
                  transition: { staggerChildren: 0.07, delayChildren: 0.05 },
                },
              }}
            >
              {revenueGroupData.map(
                ({
                  name,
                  color,
                  total,
                  amount,
                  rate,
                  rateTextClass,
                  rateBarClass,
                  barWidthPct,
                }) => (
                  <motion.div
                    key={name}
                    variants={{
                      hidden: { opacity: 0, y: 14 },
                      visible: {
                        opacity: 1,
                        y: 0,
                        transition: { type: "spring", stiffness: 320, damping: 24 },
                      },
                    }}
                    whileHover={{ y: -2, scale: 1.02 }}
                    transition={{ type: "spring", stiffness: 400, damping: 22 }}
                    className="rounded-2xl border border-border bg-card p-4 flex flex-col gap-3 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground truncate leading-tight">
                        {name}
                      </span>
                      <div className="flex items-center gap-2">
                        <ExportToggle
                          checked={selectedOverviewSections.has("revenueGroups")}
                          onToggle={() => toggleOverviewSection("revenueGroups")}
                          label=""
                          ariaLabel={`Exporter le groupe ${name}`}
                        />
                        <span
                          className="w-3 h-3 rounded-full flex-none shadow-sm ring-2 ring-border"
                          style={{ background: color }}
                        />
                      </div>
                    </div>

                    <div className="text-2xl font-black text-foreground tabular-nums leading-none">
                      {fmtN(total)}
                    </div>

                    <div className="space-y-1.5 mt-auto">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-muted-foreground">{fmtAmount(amount)} TND</span>
                        <span className={cn("font-semibold", rateTextClass)}>{fmtPct(rate)}</span>
                      </div>

                      <div className="h-1 rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-700",
                            rateBarClass,
                          )}
                          style={{ width: `${barWidthPct}%` }}
                        />
                      </div>
                    </div>
                  </motion.div>
                ),
              )}
            </motion.div>
          )}

          <DraggableAutoGrid
            items={cards}
            onChange={(nextCards) => {
              const nextOrder = nextCards.map((card) => card.id);
              persistCardOrder(nextOrder);
            }}
          />
        </>
      )}
    </div>
  );
});
