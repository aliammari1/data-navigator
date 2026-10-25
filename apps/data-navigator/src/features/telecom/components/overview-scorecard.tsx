"use client";

import {
  Activity,
  ArrowDownUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Layers,
  Network,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Signal,
  Smartphone,
  Tag,
  TrendingUp,
  Wifi,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import dynamic from "next/dynamic";
import React, { memo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useHierarchicalScorecardTable } from "@/features/telecom/hooks/use-hierarchical-scorecard-table";
import { useOverviewScorecard } from "@/features/telecom/hooks/use-overview-scorecard";
import {
  useOverviewCanalSelection,
  useSimulatedSlaMap,
} from "@/features/telecom/hooks/use-telecom-time-ui";
import {
  fmtAverageTicket,
  fmtCurrencyDinars,
  fmtDuration,
  fmtN,
  fmtPct,
} from "@/features/telecom/lib/format";
import {
  type CanalHierarchyItem,
  getExecutiveHealth,
  getOverviewStatusPresentation,
  getSlaState,
  presentExecutiveChargeAbonnesCard,
  presentKpiStatusStackSegments,
  presentOverviewDiagnosticPane,
  presentScorecardVolumeShare,
  presentVisibleScorecardChildren,
  type ScorecardSortBy,
  type ScorecardSortDir,
  TELECOM_SLA_TARGET,
} from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

const ChartSkeleton = ({ h = "h-52" }: { h?: string }) => (
  <Skeleton className={cn(h, "w-full rounded-xl")} />
);

const HourlyChart = dynamic(
  () => import("./hourly-chart").then((m) => ({ default: m.HourlyChart })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const StatusDonut = dynamic(
  () => import("./status-donut").then((m) => ({ default: m.StatusDonut })),
  { ssr: false, loading: () => <ChartSkeleton h="h-44" /> },
);

const DailyTrendChart = dynamic(
  () => import("./daily-trend-chart").then((m) => ({ default: m.DailyTrendChart })),
  { ssr: false, loading: () => <ChartSkeleton h="h-56" /> },
);

/** @deprecated Import from `@/features/telecom/lib/format` */
export const formatCurrencyDinars = fmtCurrencyDinars;
/** @deprecated Import from `@/features/telecom/lib/format` */
export const formatAverageTicket = fmtAverageTicket;

// ─── 1. Executive Metric Ribbon (Bandeau de Santé Apaisé) ──────────────────────

function ExecutiveHealthRibbon({ kpi }: { kpi: Types.KPISummary }) {
  const { isSlaMet, isSlaWarning, errorRate } = getExecutiveHealth(kpi);
  const statusStack = presentKpiStatusStackSegments(kpi);
  const chargeAbonnes = presentExecutiveChargeAbonnesCard(kpi);

  const totalCurrency = fmtCurrencyDinars(kpi.totalAmount);

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
        {/* Metric 1: Volume */}
        <div className="flex flex-col justify-between space-y-2 pr-0 sm:pr-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              <Layers className="size-3.5 text-indigo-400" />
              Volume de Flux
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
              <span className="size-1.5 rounded-full bg-indigo-500 animate-pulse" />
              Actif
            </span>
          </div>

          <div>
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-foreground tabular-nums">
              {fmtN(kpi.totalTransactions)}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="text-emerald-500 font-semibold tabular-nums">
                {fmtN(kpi.successCount)} réussies
              </span>
              <span>•</span>
              <span className="text-rose-400 font-medium tabular-nums">
                {fmtN(kpi.declinedCount)} échecs ({fmtPct(errorRate)})
              </span>
            </div>
          </div>

          <div className="text-[10px] text-muted-foreground/80">
            Total des transactions traitées
          </div>
        </div>

        {/* Metric 2: Qualité & SLA */}
        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pt-0 sm:px-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              {isSlaMet ? (
                <ShieldCheck className="size-3.5 text-emerald-400" />
              ) : (
                <ShieldAlert className="size-3.5 text-rose-400" />
              )}
              Taux de Succès Global
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                isSlaMet
                  ? "bg-emerald-500/10 text-emerald-500"
                  : isSlaWarning
                    ? "bg-amber-500/10 text-amber-500"
                    : "bg-rose-500/10 text-rose-400",
              )}
            >
              {isSlaMet ? "✓ SLA Conforme" : "⚠ Sous Cible"} (Cible: {TELECOM_SLA_TARGET}%)
            </span>
          </div>

          <div>
            <div
              className={cn(
                "text-2xl lg:text-3xl font-black tracking-tight tabular-nums",
                isSlaMet ? "text-emerald-500" : isSlaWarning ? "text-amber-500" : "text-rose-400",
              )}
            >
              {fmtPct(kpi.successRate)}
            </div>

            <div className="mt-2 h-1.5 w-full rounded-full bg-muted/60 overflow-hidden flex">
              {statusStack.map((segment) => (
                <div
                  key={segment.title}
                  className={cn("h-full transition-all", segment.className)}
                  style={{ width: `${segment.widthPct}%` }}
                  title={segment.title}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-muted-foreground/80">
            <span>{fmtN(kpi.instanceCount)} en instance</span>
            <span>{fmtN(kpi.refundCount)} remboursées</span>
          </div>
        </div>

        {/* Metric 3: Volume Financier */}
        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pt-0 sm:px-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              <CreditCard className="size-3.5 text-sky-400" />
              Volume Financier
            </span>
            <span className="text-[10px] font-semibold text-muted-foreground/80">
              {totalCurrency.compact}
            </span>
          </div>

          <div>
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-foreground tabular-nums">
              {totalCurrency.full}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Panier moyen :</span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatAverageTicket(kpi.avgAmount)}
              </span>
            </div>
          </div>

          <div className="text-[10px] text-muted-foreground/80">
            Chiffre d'affaires total cumulé
          </div>
        </div>

        {/* Metric 4: Profil Système */}
        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pt-0 sm:pl-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              <Zap className="size-3.5 text-amber-400" />
              Charge & Abonnés
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
              <Clock className="size-3" />
              {chargeAbonnes.peakHourBadge}
            </span>
          </div>

          <div>
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-foreground tabular-nums">
              {chargeAbonnes.uniqueCustomersLabel}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Temps de traitement :</span>
              <span className="font-semibold text-foreground tabular-nums">
                {chargeAbonnes.processingLabel}
              </span>
            </div>
          </div>

          <div className="text-[10px] text-muted-foreground/80">
            Clients uniques servis sur la période
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 2. Minimalist In-Cell Status Micro-Bar ───────────────────────────────────

function SleekStatusBar({ item }: { item: CanalHierarchyItem }) {
  if (!item.total) {
    return <div className="h-1.5 w-24 rounded-full bg-muted/40" />;
  }
  const { bars } = getOverviewStatusPresentation(item, { includeOtherInBar: false });

  return (
    <div
      className="group relative flex h-2 w-28 sm:w-32 rounded-full overflow-hidden bg-muted/40 cursor-help"
      title={bars
        .map((row) => `${row.label}: ${fmtN(row.count)} (${fmtPct(row.percentage)})`)
        .join(" • ")}
    >
      {bars.map((row) => (
        <div
          key={row.key}
          className={`${row.barClassName} h-full`}
          style={{ width: `${row.percentage}%` }}
        />
      ))}
    </div>
  );
}

// ─── 3. Calm SLA Cell ─────────────────────────────────────────────────────────

function CalmSlaCell({
  rate,
  target = 95.0,
  simulatedRate,
}: {
  rate: number;
  target?: number;
  simulatedRate?: number;
}) {
  const { effectiveRate, isMet, isWarning, isSimulated } = getSlaState(
    rate,
    target,
    80,
    simulatedRate,
  );

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={cn(
          "font-bold text-xs tabular-nums",
          isMet ? "text-emerald-500" : isWarning ? "text-amber-500" : "text-rose-400",
        )}
      >
        {fmtPct(effectiveRate)}
      </span>
      {isSimulated ? (
        <span className="rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide bg-primary/10 text-primary border border-primary/30">
          Simulé
        </span>
      ) : (
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide",
            isMet
              ? "bg-emerald-500/10 text-emerald-500"
              : isWarning
                ? "bg-amber-500/10 text-amber-500"
                : "bg-rose-500/10 text-rose-400",
          )}
        >
          {isMet ? "SLA OK" : `< ${target}%`}
        </span>
      )}
    </div>
  );
}

// ─── 4. Recursive Hierarchical Row Component ──────────────────────────────────

function HierarchicalScorecardRow({
  item,
  parentItem = null,
  expandedIds,
  onToggleExpand,
  selectedId,
  onSelectNode,
  searchQuery,
  sortBy,
  sortDir,
}: {
  item: CanalHierarchyItem;
  parentItem?: CanalHierarchyItem | null;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  selectedId: string | null;
  onSelectNode: (id: string | null) => void;
  searchQuery: string;
  sortBy: ScorecardSortBy;
  sortDir: ScorecardSortDir;
}) {
  const isSearching = searchQuery.trim().length > 0;
  const isExpanded = isSearching || expandedIds.has(item.id);
  const isSelected = selectedId === item.id;
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const Icon = item.icon;

  const simulatedSlaMap = useSimulatedSlaMap();
  const simRate = simulatedSlaMap[item.id];

  const visibleChildren = presentVisibleScorecardChildren(item, searchQuery, sortBy, sortDir);

  // Clean, visual indentation without noise
  const indentPadding =
    item.depth === 0
      ? "pl-4"
      : item.depth === 1
        ? "pl-8"
        : item.depth === 2
          ? "pl-12"
          : item.depth === 3
            ? "pl-16"
            : "pl-20";

  return (
    <React.Fragment>
      <tr
        onClick={() => {
          if (hasChildren) {
            onToggleExpand(item.id);
          }
          onSelectNode(isSelected ? null : item.id);
        }}
        className={cn(
          "group cursor-pointer select-none transition-colors border-b border-border/30",
          isSelected
            ? "bg-primary/10 border-l-3 border-l-primary"
            : isExpanded && hasChildren
              ? "bg-muted/15 hover:bg-muted/30"
              : "hover:bg-muted/30",
          item.depth === 0 && "font-semibold bg-muted/5",
        )}
      >
        {/* 1. Name & Clean Expand Indicator */}
        <td className={cn("py-2.5 pr-4", indentPadding)}>
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Smooth Chevron */}
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(item.id);
                }}
                className="size-5 rounded flex items-center justify-center text-muted-foreground group-hover:text-foreground hover:bg-muted/60 transition-transform"
                aria-label={isExpanded ? "Replier" : "Déplier"}
              >
                <ChevronRight
                  className={cn(
                    "size-3.5 transition-transform duration-200",
                    isExpanded && "rotate-90",
                  )}
                />
              </button>
            ) : (
              <span className="size-5 flex items-center justify-center text-muted-foreground/40 text-xs font-mono">
                ↳
              </span>
            )}

            {/* Icon */}
            {Icon ? (
              <div
                className={cn(
                  "size-5.5 rounded-md grid place-items-center flex-none border border-border/60 bg-background shadow-2xs",
                  item.color,
                )}
              >
                <Icon className="size-3" />
              </div>
            ) : (
              <div
                className="size-2 rounded-full flex-none ring-2 ring-border/50"
                style={{ background: item.color ?? "#94a3b8" }}
              />
            )}

            {/* Channel / Category Name */}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onSelectNode(isSelected ? null : item.id);
              }}
              aria-pressed={isSelected}
              aria-label={`${isSelected ? "Désélectionner" : "Sélectionner"} ${item.name}`}
              className={cn(
                "truncate text-left text-xs hover:underline focus-visible:outline-2 focus-visible:outline-primary",
                item.depth === 0
                  ? "font-bold text-foreground"
                  : item.depth === 1
                    ? "font-semibold text-foreground/95"
                    : "font-medium text-foreground/85",
              )}
            >
              {item.name}
            </button>

            {/* Subtle child count hint when collapsed */}
            {hasChildren && !isExpanded && (
              <span className="rounded-full bg-muted/60 px-1.5 py-0.2 text-[9px] font-medium text-muted-foreground flex-none">
                {item.children?.length}
              </span>
            )}
          </div>
        </td>

        {/* 2. Volume */}
        <td className="px-4 py-2.5 w-36">
          <div className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "tabular-nums text-xs",
                item.depth === 0
                  ? "font-extrabold text-foreground"
                  : "font-semibold text-foreground/90",
              )}
            >
              {fmtN(item.total)}
            </span>
            <span className="text-[10px] text-muted-foreground font-medium tabular-nums">
              ({presentScorecardVolumeShare(item, parentItem)})
            </span>
          </div>
        </td>

        {/* 3. Statuts Micro-Bar */}
        <td className="px-4 py-2.5 w-36">
          <SleekStatusBar item={item} />
        </td>

        {/* 4. SLA */}
        <td className="px-4 py-2.5 w-32">
          <CalmSlaCell rate={item.successRate} target={95.0} simulatedRate={simRate} />
        </td>

        {/* 5. Chiffre d'Affaires */}
        <td className="px-4 py-2.5 text-right w-44">
          <div className="flex flex-col items-end">
            <span
              className={cn(
                "tabular-nums text-xs",
                item.depth === 0 ? "font-bold text-foreground" : "font-semibold text-foreground/90",
              )}
            >
              {formatCurrencyDinars(item.amount).full}
            </span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              Moy: {formatAverageTicket(item.avgAmount)}
            </span>
          </div>
        </td>
      </tr>

      {/* Render Subrows when unfolded */}
      {isExpanded &&
        visibleChildren.map((child) => (
          <HierarchicalScorecardRow
            key={child.id}
            item={child}
            parentItem={item}
            expandedIds={expandedIds}
            onToggleExpand={onToggleExpand}
            selectedId={selectedId}
            onSelectNode={onSelectNode}
            searchQuery={searchQuery}
            sortBy={sortBy}
            sortDir={sortDir}
          />
        ))}
    </React.Fragment>
  );
}

// ─── 5. Hierarchical Scorecard Table Master Container ─────────────────────────

function HierarchicalScorecardTable({
  canals,
  selectedCanalId,
  onSelectCanal,
  isExportSelected,
  onToggleExport,
  leafStats,
}: {
  canals: Types.CanalSummary[];
  selectedCanalId: string | null;
  onSelectCanal: (id: string | null) => void;
  isExportSelected: boolean;
  onToggleExport: () => void;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const {
    expandedGroups,
    searchQuery,
    setSearchQuery,
    operationalFilter,
    setOperationalFilter,
    sortBy,
    sortDir,
    handleSort,
    toggleNodeExpand,
    expandAll,
    collapseAll,
    displayedTree,
    selectedItem,
  } = useHierarchicalScorecardTable(canals, selectedCanalId, leafStats);

  return (
    <div className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
      {/* Refined Minimalist Toolbar */}
      <div className="p-3.5 border-b border-border/80 bg-muted/15 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
            <Layers className="size-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-foreground">Scorecard des Canaux & Produits</h3>
            <span className="text-[10px] text-muted-foreground">
              Cliquez sur une ligne pour déplier les sous-catégories
            </span>
          </div>
        </div>

        {/* Operational Filter Tabs & Search */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Operational Triage Tabs */}
          <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setOperationalFilter("all")}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                operationalFilter === "all"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Tous les flux
            </button>
            <button
              type="button"
              onClick={() => setOperationalFilter("high_revenue")}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                operationalFilter === "high_revenue"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Top Revenu
            </button>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
            <input
              type="text"
              placeholder="Rechercher canal…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 w-28 sm:w-36 rounded-lg border border-border/80 bg-background pl-7 pr-6 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden focus:ring-1 focus:ring-primary/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          {/* Expand / Collapse All */}
          <div className="hidden md:flex items-center gap-1 text-[11px] border border-border/80 rounded-lg px-2 py-0.5 bg-background">
            <button
              type="button"
              onClick={expandAll}
              className="text-muted-foreground hover:text-foreground"
            >
              Tout déplier
            </button>
            <span className="text-muted-foreground/40">•</span>
            <button
              type="button"
              onClick={collapseAll}
              className="text-muted-foreground hover:text-foreground"
            >
              Replier
            </button>
          </div>

          {/* Export toggle */}
          <button
            type="button"
            onClick={onToggleExport}
            className={cn(
              "flex items-center gap-1.5 h-7 rounded-lg border px-2 text-[11px] font-semibold transition-colors",
              isExportSelected
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted/50",
            )}
            title="Inclure dans le rapport d'export"
          >
            {isExportSelected && <Check className="size-3 text-primary" />}
            Export
          </button>
        </div>
      </div>

      {/* Selected Item Indicator */}
      {selectedItem && (
        <div className="bg-primary/5 border-b border-primary/20 px-4 py-1.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-primary animate-pulse" />
            <span className="font-semibold text-primary">
              Diagnostic actif : {selectedItem.name}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectCanal(null)}
            className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
          >
            <X className="size-3" />
            Afficher la vue globale
          </button>
        </div>
      )}

      {/* Clean, Non-Fatiguing Data Table with Sortable Headers */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border/80 bg-muted/20 text-muted-foreground text-[10px] uppercase font-semibold tracking-wider select-none">
              <th
                aria-sort={
                  sortBy === "name" ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                }
                className="px-4 py-2.5 text-left min-w-[280px]"
              >
                <button
                  type="button"
                  onClick={() => handleSort("name")}
                  className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                >
                  <span>Canal / Famille de Produit</span>
                  {sortBy === "name" && <ArrowDownUp className="size-3 text-primary" />}
                </button>
              </th>

              <th
                aria-sort={
                  sortBy === "volume" ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                }
                className="px-4 py-2.5 text-left w-36"
              >
                <button
                  type="button"
                  onClick={() => handleSort("volume")}
                  className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                >
                  <span>Volume (Tx)</span>
                  {sortBy === "volume" && <ArrowDownUp className="size-3 text-primary" />}
                </button>
              </th>

              <th className="px-4 py-2.5 text-left w-36">
                <span>Qualité des Statuts</span>
              </th>

              <th
                aria-sort={
                  sortBy === "rate" ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                }
                className="px-4 py-2.5 text-left w-32"
              >
                <button
                  type="button"
                  onClick={() => handleSort("rate")}
                  className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                >
                  <span>Taux & SLA</span>
                  {sortBy === "rate" && <ArrowDownUp className="size-3 text-primary" />}
                </button>
              </th>

              <th
                aria-sort={
                  sortBy === "amount" ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                }
                className="px-4 py-2.5 text-right w-44"
              >
                <button
                  type="button"
                  onClick={() => handleSort("amount")}
                  className="flex w-full items-center justify-end gap-1.5 hover:text-foreground transition-colors"
                >
                  <span>Chiffre d'Affaires</span>
                  {sortBy === "amount" && <ArrowDownUp className="size-3 text-primary" />}
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border/30">
            {displayedTree.map((root) => (
              <HierarchicalScorecardRow
                key={root.id}
                item={root}
                expandedIds={expandedGroups}
                onToggleExpand={toggleNodeExpand}
                selectedId={selectedCanalId}
                onSelectNode={onSelectCanal}
                searchQuery={searchQuery}
                sortBy={sortBy}
                sortDir={sortDir}
              />
            ))}
            {displayedTree.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted-foreground">
                  Aucun canal ne correspond aux filtres actuels.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer */}
      <div className="p-3 border-t border-border/80 bg-muted/15 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {displayedTree.length} familles affichées • Déroulez chaque ligne pour inspecter les
          sous-canaux
        </span>
        <span className="text-[10px] text-muted-foreground/80">
          Astuce : Cliquez sur les en-têtes de colonnes (Volume, SLA, CA) pour trier
        </span>
      </div>
    </div>
  );
}

// ─── 6. Diagnostic Dual-Pane Section ─────────────────────────────────────────

function DiagnosticDualPane({
  hourly,
  statusData,
  kpi,
  selectedItem,
  isExportHourly,
  onToggleExportHourly,
  isExportStatus,
  onToggleExportStatus,
}: {
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  kpi: Types.KPISummary | null;
  selectedItem: CanalHierarchyItem | null;
  isExportHourly: boolean;
  onToggleExportHourly: () => void;
  isExportStatus: boolean;
  onToggleExportStatus: () => void;
}) {
  const { activeStatusData, activeStatusTotal, statusBreakdownRows } =
    presentOverviewDiagnosticPane(statusData, kpi, selectedItem);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Pane 1: Distribution Horaire */}
      <div className="lg:col-span-7 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <Clock className="size-4 text-primary" />
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Distribution Horaire des Flux (24h)
              </h4>
              <p className="text-[10px] text-muted-foreground">
                {selectedItem
                  ? `Analyse temporelle focalisée sur : ${selectedItem.name}`
                  : "Profil de charge horaire et identification des heures critiques"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {kpi?.peakHour !== undefined && (
              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
                Pic : {kpi.peakHour}h00
              </span>
            )}
            <button
              type="button"
              onClick={onToggleExportHourly}
              className={cn(
                "size-6 rounded border flex items-center justify-center text-[9px] font-bold transition-colors",
                isExportHourly
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/80 text-muted-foreground hover:bg-muted/50",
              )}
              title="Inclure dans l'export"
            >
              ✓
            </button>
          </div>
        </div>

        <div className="my-3">
          <HourlyChart data={hourly} />
        </div>

        <div className="text-[10px] text-muted-foreground bg-muted/20 rounded-lg p-2 flex items-center justify-between">
          <span>Charge horaire lissée sur la journée</span>
          <span className="font-semibold text-foreground">24 intervalles</span>
        </div>
      </div>

      {/* Pane 2: Diagnostic Défaillances & Statuts */}
      <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Santé des Transactions & Statuts
              </h4>
              <p className="text-[10px] text-muted-foreground">
                {selectedItem
                  ? `Statuts de : ${selectedItem.name} • Taux ${fmtPct(selectedItem.successRate)}`
                  : "Répartition par état et détection des anomalies"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleExportStatus}
            className={cn(
              "size-6 rounded border flex items-center justify-center text-[9px] font-bold transition-colors",
              isExportStatus
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/80 text-muted-foreground hover:bg-muted/50",
            )}
            title="Inclure dans l'export"
          >
            ✓
          </button>
        </div>

        <div className="my-2">
          <StatusDonut data={activeStatusData} total={activeStatusTotal} />
        </div>

        {/* Dense Status Breakdown List */}
        <div className="space-y-1 pt-2 border-t border-border/80">
          {statusBreakdownRows.map((s) => (
            <div
              key={s.status}
              className="flex items-center justify-between text-xs py-0.5 hover:bg-muted/30 px-1 rounded transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="size-2 rounded-full flex-none shadow-2xs"
                  style={{ background: s.color }}
                />
                <span className="truncate font-medium text-foreground">{s.status}</span>
              </div>

              <div className="flex items-center gap-3 tabular-nums text-xs">
                <span className="font-bold text-foreground">{fmtN(s.count)}</span>
                <span className="w-12 text-right text-muted-foreground font-medium">
                  {fmtPct(s.percentage)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── 7. Master Scorecard Export Component ─────────────────────────────────────

export const OverviewScorecard = memo(function OverviewScorecard({
  kpi,
  canals,
  hourly,
  statusData,
  m,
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
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const { selectedCanalId, setSelectedCanalId, setDisplayMode } = useOverviewCanalSelection();

  const { selectedItem } = useOverviewScorecard(canals, selectedCanalId, leafStats);

  return (
    <div className="space-y-5">
      {/* 1. Executive Health Ribbon (4 metrics) */}
      {kpi && <ExecutiveHealthRibbon kpi={kpi} />}

      {/* Selected Channel Focus Bridge Banner */}
      {selectedItem && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 rounded-full bg-primary animate-pulse" />
            <div>
              <span className="text-xs font-bold text-foreground">
                Canal en focus : <strong>{selectedItem.name}</strong>
              </span>
              <p className="text-[11px] text-muted-foreground">
                {fmtN(selectedItem.total)} transactions • SLA {fmtPct(selectedItem.successRate)} •{" "}
                {formatCurrencyDinars(selectedItem.amount).full}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDisplayMode("flow")}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 transition-all shadow-xs"
              title="Basculer vers le Graphe Visuel pour inspecter l'arborescence et simuler les SLAs"
            >
              <Network className="size-3.5" />
              <span>Ouvrir dans le Graphe Visuel</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedCanalId(null)}
              className="flex size-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
              title="Désélectionner le canal"
              aria-label="Désélectionner le canal"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Hierarchical Scorecard Table with Click-to-Expand Subrows */}
      <HierarchicalScorecardTable
        canals={canals}
        selectedCanalId={selectedCanalId}
        onSelectCanal={setSelectedCanalId}
        isExportSelected={selectedOverviewSections.has("canalTable")}
        onToggleExport={() => toggleOverviewSection("canalTable")}
        leafStats={leafStats}
      />

      {/* 3. Targeted Diagnostic Dual-Pane */}
      <DiagnosticDualPane
        hourly={hourly}
        statusData={statusData}
        kpi={kpi}
        selectedItem={selectedItem}
        isExportHourly={selectedOverviewSections.has("hourly")}
        onToggleExportHourly={() => toggleOverviewSection("hourly")}
        isExportStatus={selectedOverviewSections.has("status")}
        onToggleExportStatus={() => toggleOverviewSection("status")}
      />

      {/* 4. Full-width Daily Trend */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
        <div className="flex items-center justify-between pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-primary" />
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Tendance Journalière des Transactions
              </h4>
              <p className="text-[10px] text-muted-foreground">
                Évolution temporelle multi-jours des flux et succès
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleOverviewSection("dailyTrend")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors",
              selectedOverviewSections.has("dailyTrend")
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 text-muted-foreground hover:bg-muted/50",
            )}
          >
            {selectedOverviewSections.has("dailyTrend") && (
              <span className="size-3 rounded border border-primary bg-primary text-primary-foreground flex items-center justify-center text-[8px]">
                ✓
              </span>
            )}
            Exporter
          </button>
        </div>

        <div className="pt-4">
          <DailyTrendChart fetchDailyTrend={fetchDailyTrend} m={m} />
        </div>
      </div>
    </div>
  );
});
