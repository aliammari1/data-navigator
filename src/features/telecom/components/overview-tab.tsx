"use client";

import {
  Activity,
  BarChart2,
  CheckCircle2,
  Clock,
  Layers,
  LayoutGrid,
  Network,
  Pin,
  RefreshCw,
  Table2,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import { memo, useEffect, useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { buildOption } from "@/features/data-formulator/core/chart-options";
import { useWidgetRegistry } from "@/features/data-formulator/core/widget-registry";
import { type DesktopWidget, useWidgets } from "@/features/desktop/store/desktop-store";
import { CANAL_CONFIG, STATUS_COLORS } from "@/features/telecom/lib/canal-config";
import { fmtAmount, fmtDuration, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { REVENUE_GROUPS } from "@/features/telecom/lib/revenue-groups";
import { aggregateMetrics, calculateSuccessRate } from "@/features/telecom/lib/telecom-math";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { AlertBanner } from "./alert-banner";
import { AnimCounter } from "./anim-counter";
import { type DashboardCardItem, DraggableAutoGrid } from "./draggable-auto-grid";
import { KPICard, type KPICardProps } from "./kpi-card";
import { OverviewFlow } from "./overview-flow";
import { OverviewScorecard } from "./overview-scorecard";
import { Section } from "./section";

// Custom data-formulator widgets render through the shared telecom EChart
// surface (OffscreenCanvas worker + tree-shaken core, with an echarts-for-react
// fallback). Lazy-loaded so the chart code stays out of the initial route JS.
const ReactEChartsWidget = dynamic(() => import("./echart").then((m) => ({ default: m.EChart })), {
  ssr: false,
});

const ChartSkeleton = ({ h = "h-48" }: { h?: string }) => (
  <div className={`${h} rounded-xl bg-muted/40 animate-pulse`} />
);

const AmountPieChart = dynamic(
  () => import("./amount-pie-chart").then((m) => ({ default: m.AmountPieChart })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const CanalShareChart = dynamic(
  () => import("./canal-share-chart").then((m) => ({ default: m.CanalShareChart })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const DailyTrendChart = dynamic(
  () => import("./daily-trend-chart").then((m) => ({ default: m.DailyTrendChart })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const HourlyChart = dynamic(
  () => import("./hourly-chart").then((m) => ({ default: m.HourlyChart })),
  { ssr: false, loading: () => <ChartSkeleton h="h-56" /> },
);

const StatusDonut = dynamic(
  () => import("./status-donut").then((m) => ({ default: m.StatusDonut })),
  { ssr: false, loading: () => <ChartSkeleton h="h-32" /> },
);

const SuccessRateTrendChart = dynamic(
  () =>
    import("./success-rate-trend-chart").then((m) => ({
      default: m.SuccessRateTrendChart,
    })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const OVERVIEW_CARD_ORDER_KEY = "telecom-overview-card-order-v1";

function sortCardsBySavedOrder(
  cards: DashboardCardItem[],
  savedOrder: string[],
): DashboardCardItem[] {
  const byId = new Map(cards.map((card) => [card.id, card]));

  const ordered = savedOrder.map((id) => byId.get(id)).filter(Boolean) as DashboardCardItem[];

  const missing = cards.filter((card) => !savedOrder.includes(card.id));

  return [...ordered, ...missing];
}

function readSavedCardOrder(): string[] {
  if (typeof localStorage === "undefined") return [];

  try {
    const saved = localStorage.getItem(OVERVIEW_CARD_ORDER_KEY);
    return saved ? (JSON.parse(saved) as string[]) : [];
  } catch {
    return [];
  }
}

function saveCardOrder(order: string[]) {
  try {
    localStorage.setItem(OVERVIEW_CARD_ORDER_KEY, JSON.stringify(order));
  } catch {}
}

function PinChartButton({
  widgetId,
  title,
  isPinned,
}: {
  widgetId: string;
  title: string;
  isPinned: boolean;
}) {
  const doPinFormulatorWidget = useDashboardHistoryStore((s) => s.doPinFormulatorWidget);
  const doUnpinFormulatorWidget = useDashboardHistoryStore((s) => s.doUnpinFormulatorWidget);

  return (
    <button
      type="button"
      aria-label={
        isPinned
          ? `Désépingler ${title} du tableau de bord`
          : `Épingler ${title} au tableau de bord`
      }
      onClick={() =>
        isPinned ? doUnpinFormulatorWidget(widgetId, title) : doPinFormulatorWidget(widgetId, title)
      }
      title={isPinned ? "Désépingler du tableau de bord" : "Épingler au tableau de bord"}
      className={`absolute right-3 top-3 z-10 grid size-7 place-items-center rounded-lg border transition-all ${
        isPinned
          ? "border-[hsl(var(--win-accent))/30] bg-[hsl(var(--win-accent))/10] text-[hsl(var(--win-accent))] opacity-100"
          : "border-border bg-background/80 text-muted-foreground opacity-0 group-hover:opacity-100"
      } hover:border-[hsl(var(--win-accent))/30] hover:bg-[hsl(var(--win-accent))/10] hover:text-[hsl(var(--win-accent))]`}
    >
      <Pin className={`size-3.5 ${isPinned ? "fill-current" : ""}`} />
    </button>
  );
}

/**
 * Generic "pin to desktop" toggle. Pin state is derived from the desktop store
 * (a widget matching `match`), so the button reflects reality and toggles
 * correctly. Removal flows through the dashboard history so it lands in the
 * undo/redo lineage like every other pin action.
 */
function usePinToDesktop(opts: {
  type: DesktopWidget["type"];
  config: Record<string, unknown>;
  match: (w: DesktopWidget) => boolean;
  label: string;
}) {
  const widgets = useWidgets();
  const doPinWidget = useDashboardHistoryStore((s) => s.doPinWidget);
  const doRemoveWidget = useDashboardHistoryStore((s) => s.doRemoveWidget);
  const existing = widgets.find(opts.match);

  return {
    pinned: Boolean(existing),
    toggle: () => {
      if (existing) {
        doRemoveWidget(
          existing.id,
          existing.type,
          existing.config,
          existing.x,
          existing.y,
          opts.label,
        );
      } else {
        const offset = 20 + widgets.length * 16;
        doPinWidget(opts.type, opts.config, offset, offset, opts.label);
      }
    },
  };
}

/** Pin/unpin a built-in KPI card to the desktop as a live `kpi` widget. */
function useKpiPin(metric: string, label: string) {
  return usePinToDesktop({
    type: "kpi",
    config: { metric },
    match: (w) => w.type === "kpi" && w.config.metric === metric,
    label: `Indicateur (${label})`,
  });
}

/** Pin/unpin a built-in chart card to the desktop as its compact widget. */
function useChartPin(type: DesktopWidget["type"], label: string) {
  return usePinToDesktop({
    type,
    config: {},
    match: (w) => w.type === type,
    label,
  });
}

/** Compact pin button for a built-in chart card's Section action slot. */
function ChartPinButton({ type, label }: { type: DesktopWidget["type"]; label: string }) {
  const { pinned, toggle } = useChartPin(type, label);
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        toggle();
      }}
      title={pinned ? "Retirer du bureau" : "Épingler au bureau"}
      aria-label={pinned ? "Retirer du bureau" : "Épingler au bureau"}
      aria-pressed={pinned}
      className={cn(
        "grid size-7 place-items-center rounded-lg border transition-colors",
        pinned
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-primary",
      )}
    >
      <Pin className={cn("size-3.5", pinned && "fill-current")} />
    </button>
  );
}

/** Alias for the presentational card so the wrapper can render it by another name. */
const KpiCardBase = KPICard;

/**
 * KPICard wrapper that adds the desktop pin button for KPIs carrying a
 * `kpiKey`. Cards without a `kpiKey` render unchanged.
 */
function PinnableKpiCard(props: KPICardProps) {
  const metric = props.kpiKey ? String(props.kpiKey) : "";
  const label = typeof props.label === "string" ? props.label : metric;
  const { pinned, toggle } = useKpiPin(metric, label);
  if (!metric) return <KpiCardBase {...props} />;
  return <KpiCardBase {...props} pinned={pinned} onPin={toggle} />;
}

function ExportToggle({
  checked,
  onToggle,
  label = "Exporter",
  ariaLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  label?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel ?? (label || "Exporter")}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors",
        checked
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:bg-muted",
      )}
      aria-pressed={checked}
    >
      <span
        className={cn(
          "flex h-3.5 w-3.5 items-center justify-center rounded border",
          checked ? "border-primary bg-primary" : "border-border",
        )}
      >
        {checked && (
          <svg
            aria-hidden="true"
            viewBox="0 0 10 10"
            className="h-2.5 w-2.5 text-white"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <polyline points="1.5,5 4,7.5 8.5,2.5" />
          </svg>
        )}
      </span>
      {label}
    </button>
  );
}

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
}) {
  const displayMode = useTelecomTimeStore((s) => s.displayMode);
  const setDisplayMode = useTelecomTimeStore((s) => s.setDisplayMode);
  const restoreDisplayMode = useTelecomTimeStore((s) => s.restoreDisplayMode);

  const [cardOrder, setCardOrder] = useState<string[]>(readSavedCardOrder);

  useEffect(() => restoreDisplayMode(), [restoreDisplayMode]);

  const effectiveKpi = kpi;
  const effectiveCanals = canals;
  const effectiveStatusData = statusData;

  const revenueGroupData = useMemo(() => {
    return Object.entries(REVENUE_GROUPS).map(([name, { keys, color }]) => {
      const matching = effectiveCanals.filter((c) => keys.includes(c.key));
      const m = aggregateMetrics(matching);
      const rate = calculateSuccessRate(m.success, m.total);
      return { name, color, total: m.total, success: m.success, amount: m.amount, rate };
    });
  }, [effectiveCanals]);

  const defaultCards = useMemo<DashboardCardItem[]>(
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
              {effectiveStatusData.map((s) => (
                <div key={s.status} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-none"
                      style={{
                        background: STATUS_COLORS[s.status] ?? "#6b7280",
                      }}
                    />
                    <span className="text-xs text-muted-foreground">{s.status}</span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-muted-foreground tabular-nums">{fmtN(s.count)}</span>
                    <span className="text-muted-foreground tabular-nums w-12 text-right">
                      {fmtPct((s.count / (effectiveKpi?.totalTransactions || 1)) * 100)}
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
                  {effectiveCanals.map((c) => {
                    const cfg = CANAL_CONFIG[c.key];
                    const Icon = cfg.icon;

                    return (
                      <TableRow
                        key={c.key}
                        className="border-b border-border hover:bg-muted/40 transition-colors"
                      >
                        <TableCell className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <Icon className={cn("w-3.5 h-3.5 flex-none", cfg.color)} />
                            <span className="text-foreground font-medium whitespace-nowrap">
                              {cfg.shortLabel}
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
                        </TableCell>

                        <TableCell className="px-3 py-2.5 text-blue-600 dark:text-blue-400 tabular-nums">
                          {fmtN(c.submitted)}
                        </TableCell>

                        <TableCell className="px-3 py-2.5">
                          <span
                            className={cn(
                              "font-bold tabular-nums",
                              c.successRate >= 95
                                ? "text-emerald-600 dark:text-emerald-400"
                                : c.successRate >= 80
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-red-600 dark:text-red-400",
                            )}
                          >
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
      effectiveStatusData,
      effectiveKpi,
      selectedOverviewSections,
      toggleOverviewSection,
      hourly,
      effectiveCanals,
      fetchDailyTrend,
      m,
    ],
  );

  const { getWidgetsForPage } = useWidgetRegistry();
  const widgets = getWidgetsForPage("telecom-overview");

  const widgetCards: DashboardCardItem[] = useMemo(() => {
    return widgets.map((w) => ({
      id: w.id,
      size: w.size,
      node: (
        <div className="group relative">
          <Section title={w.title} icon={<BarChart2 className="w-4 h-4" />}>
            {w.result && w.result.data.length > 0 ? (
              <ReactEChartsWidget
                option={buildOption(w.chartSpec, w.result.data) ?? {}}
                height={240}
              />
            ) : (
              <div className="h-48 flex items-center justify-center text-muted-foreground text-xs">
                Aucune donnée à afficher pour ce graphique.
              </div>
            )}
          </Section>
          <PinChartButton widgetId={w.id} title={w.title} isPinned={Boolean(w.pinnedAt)} />
        </div>
      ),
    }));
  }, [widgets]);

  const cards = useMemo(
    () => sortCardsBySavedOrder([...defaultCards, ...widgetCards], cardOrder),
    [defaultCards, widgetCards, cardOrder],
  );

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

      {displayMode === "scorecard" ? (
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
                sub={`${fmtPct(effectiveKpi.totalTransactions > 0 ? (effectiveKpi.declinedCount / effectiveKpi.totalTransactions) * 100 : 0)} du total`}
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
              {revenueGroupData.map(({ name, color, total, amount, rate }) => (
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
                      <span
                        className={cn(
                          "font-semibold",
                          rate >= 90
                            ? "text-emerald-600 dark:text-emerald-400"
                            : rate >= 70
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-red-600 dark:text-red-400",
                        )}
                      >
                        {fmtPct(rate)}
                      </span>
                    </div>

                    <div className="h-1 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-700",
                          rate >= 90
                            ? "bg-emerald-500"
                            : rate >= 70
                              ? "bg-amber-500"
                              : "bg-red-500",
                        )}
                        style={{ width: `${Math.min(rate, 100)}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}

          <DraggableAutoGrid
            items={cards}
            onChange={(nextCards) => {
              const nextOrder = nextCards.map((card) => card.id);
              setCardOrder(nextOrder);
              saveCardOrder(nextOrder);
            }}
          />
        </>
      )}
    </div>
  );
});
