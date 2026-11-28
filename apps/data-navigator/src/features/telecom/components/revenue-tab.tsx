"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Fragment, memo, useCallback, useMemo, useRef, useState } from "react";
import { AnimCounter } from "@/features/telecom/components/anim-counter";
import { type ChartClickEvent, EChart } from "@/features/telecom/components/echart";
import {
  ledgerFamily,
  type RevenueSortField,
  useRevenueTab,
} from "@/features/telecom/hooks/use-revenue-tab";
import {
  buildRevenueSankeyOption,
  revenueSankeyChannelGroups,
} from "@/features/telecom/lib/chart-options";
import { fmtCount, fmtDt, fmtPeriod, fmtShare } from "@/features/telecom/lib/revenue-format";
import {
  describeRevenueFinding,
  getChannelSqlCondition,
  type RevenueChannelRowOutput,
  type RevenueFamilyGroup,
  type RevenueSection,
  revenueClassificationReason,
  revenueClassificationShortLabel,
} from "@/features/telecom/lib/revenue-view-model";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import type { ColumnMapping } from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export interface RevenueTabProps {
  getTableName: () => string;
  mapping?: ColumnMapping;
  dateFrom?: string;
  dateTo?: string;
}

export const RevenueTab = memo(function RevenueTab({
  getTableName,
  mapping,
  dateFrom = "",
  dateTo = "",
}: RevenueTabProps) {
  const tableName = getTableName();
  const {
    loading,
    refreshing,
    lastLoadedAt,
    error,
    hasData,
    viewModel,
    counts,
    visibleRows,
    viewMode,
    setViewMode,
    waterfallData,
    familyGroups,
    sankeyDataset,
    previousSankey,
    typeFilter,
    setTypeFilter,
    search,
    setSearch,
    sort,
    toggleSort,
    reload,
    exportCsv,
    exportSpecCsv,
  } = useRevenueTab({
    tableName,
    mapping,
    dateFrom,
    dateTo,
  });

  const [expandedChannel, setExpandedChannel] = useState<string | null>(null);
  const [activeOnly, setActiveOnly] = useState(true);
  const [focusedFamilyId, setFocusedFamilyId] = useState<string | null>(null);
  const [chartChannelNames, setChartChannelNames] = useState<readonly string[] | null>(null);
  const [chartChannelLabel, setChartChannelLabel] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<ReadonlySet<string>>(new Set());
  const [collapsedLedgerGroups, setCollapsedLedgerGroups] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const ledgerScrollRef = useRef<HTMLDivElement>(null);

  const kpis = viewModel.kpis;
  const activeChannelCount = useMemo(
    () => viewModel.channelRows.filter((c) => c.count > 0 || c.amount > 0).length,
    [viewModel.channelRows],
  );
  const averageTicket = kpis.revenueCount > 0 ? kpis.revenueAmount / kpis.revenueCount : 0;
  const hasSpecSlices = useMemo(
    () => familyGroups.some((g) => g.sections.some((s) => s.rows.length > 0)),
    [familyGroups],
  );

  const sankeyOption = useMemo(
    () => buildRevenueSankeyOption({ ...sankeyDataset, previous: previousSankey }),
    [sankeyDataset, previousSankey],
  );
  const [sankeyExpanded, setSankeyExpanded] = useState(false);
  const selectFamily = useCallback((familyId: string | null) => {
    setFocusedFamilyId(familyId);
    setChartChannelNames(null);
    setChartChannelLabel(null);
  }, []);
  // Node ids are `family:<id>` and `channel:<family id>:<channel>`; a click narrows the ledger below.
  const onSankeyClick = useCallback(
    (event: ChartClickEvent) => {
      if (event.dataType !== "node") return;
      const [kind, familyId, ...channel] = (event.data?.name ?? "").split(":");
      if (kind === "family") {
        selectFamily(focusedFamilyId === familyId ? null : familyId);
      } else if (kind === "channel") {
        setFocusedFamilyId(familyId);
        const name = channel.join(":");
        const family = sankeyDataset.families.find((group) => group.id === familyId);
        const group = family && revenueSankeyChannelGroups(family).find((g) => g.id === name);
        setChartChannelNames(group ? group.channels.map((c) => c.name) : [name]);
        setChartChannelLabel(group?.label ?? name);
      }
    },
    [focusedFamilyId, sankeyDataset.families, selectFamily],
  );
  const focusedFamilyLabel = familyGroups.find((group) => group.id === focusedFamilyId)?.label;
  const chartFilterLabel = chartChannelLabel
    ? `${focusedFamilyLabel} · ${chartChannelLabel}`
    : focusedFamilyLabel;
  // A focused family with no channel selection means "all of this family's channels".
  const chartFilterNames = useMemo(() => {
    if (!focusedFamilyId) return null;
    const family = sankeyDataset.families.find((group) => group.id === focusedFamilyId);
    return chartChannelNames ?? family?.channels.map((channel) => channel.name) ?? null;
  }, [focusedFamilyId, chartChannelNames, sankeyDataset.families]);

  const channelByName = useMemo(
    () => new Map(viewModel.channelRows.map((row) => [row.name, row])),
    [viewModel.channelRows],
  );

  const searching = search.trim().length > 0;
  const needle = search.trim().toLowerCase();

  const listedRows = useMemo(() => {
    let rows = visibleRows;
    if (activeOnly && !searching) {
      rows = rows.filter((channel) => channel.count > 0 || channel.amount > 0);
    }
    if (chartFilterNames) {
      const names = new Set(chartFilterNames);
      rows = rows.filter((channel) => names.has(channel.name));
    }
    return rows;
  }, [activeOnly, searching, visibleRows, chartFilterNames]);

  const ledger = useMemo(
    () => buildLedger(listedRows, collapsedLedgerGroups, searching),
    [listedRows, collapsedLedgerGroups, searching],
  );
  const rowVirtualizer = useVirtualizer({
    count: loading ? 0 : ledger.length,
    getScrollElement: () => ledgerScrollRef.current,
    estimateSize: (index) => (ledger[index]?.kind === "group" ? 36 : 44),
    overscan: 12,
  });
  const virtualItems = rowVirtualizer.getVirtualItems();
  const windowed = virtualItems.length > 0 && virtualItems.length < ledger.length;
  const renderedLedger = windowed ? virtualItems.map((item) => ledger[item.index]) : ledger;
  const padTop = windowed ? virtualItems[0].start : 0;
  const padBottom = windowed
    ? rowVirtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end
    : 0;

  const visibleFamilies = useMemo(
    () =>
      familyGroups.filter(
        (group) =>
          (!focusedFamilyId || group.id === focusedFamilyId) &&
          (!needle ||
            group.sections.some((section) =>
              section.rows.some((row) => row.name.toLowerCase().includes(needle)),
            )),
      ),
    [familyGroups, focusedFamilyId, needle],
  );

  const toggleChannel = (name: string) => {
    setExpandedChannel((current) => (current === name ? null : name));
  };

  const toggleSection = (ref: string) => {
    setCollapsedSections((current) => {
      const next = new Set(current);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });
  };

  // Shared (snapshot) overviews have no local DuckDB table: live revenue queries cannot run.
  if (!tableName) {
    return (
      <div className="space-y-8">
        <header className="border-b border-border/70 pb-5">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Revenu</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Transactions réussies par Type Recharge : TTCASH Voix, Voucher, Internet Sabba, Evoucher
            DATA, {SPEC_CATEGORY_LABELS.billPayment}, {SPEC_CATEGORY_LABELS.creditTransfer} et{" "}
            {SPEC_CATEGORY_LABELS.voucherForPayment} (Rédemption).
          </p>
        </header>
        <div className="border-y border-border/70 py-10 text-center">
          <p className="text-sm font-medium text-foreground">Revenu indisponible en mode partagé</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ouvrez le rapport avec votre jeu de données local pour consulter l&apos;état de revenu.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* ─── 1. Editorial Verdict + Live Sankey Money-Flow ───────────────────────── */}
      <section aria-label="État de revenu" className="border-b border-border/70 pb-7">
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">Revenu</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {loading
                ? "Calcul de l'état de revenu…"
                : describeRevenueFinding(kpis, viewModel.channelRows)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              Période : {fmtPeriod(dateFrom, dateTo)}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-muted-foreground tabular-nums">
              {refreshing ? "Actualisation…" : lastLoadedAt ? formatFreshness(lastLoadedAt) : "—"}
            </span>
            <button
              type="button"
              onClick={() => void reload()}
              disabled={loading || refreshing}
              aria-label="Actualiser"
              className="grid size-8 place-items-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            <AlertTriangle className="size-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => void reload()}
              className="font-semibold hover:underline"
            >
              Réessayer
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8">
          {/* Left: Mercury-style typographic verdict & accounting equation */}
          <div className="space-y-6">
            {loading ? (
              <div className="space-y-4">
                <div className="h-12 w-64 animate-pulse rounded-lg bg-muted/40" />
                <div className="h-5 w-full animate-pulse rounded-md bg-muted/30" />
                <div className="h-10 w-full animate-pulse rounded-md bg-muted/30" />
              </div>
            ) : (
              <>
                <div>
                  <div className="text-xs text-muted-foreground">Revenu net monétisé</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums sm:text-5xl">
                      <AnimCounter value={kpis.revenueAmount} dec={3} />
                    </span>
                    <span className="text-lg font-normal text-muted-foreground">DT</span>
                  </div>
                </div>

                {/* Live Accounting Equation: Gross - Excluded = Net */}
                <dl className="grid grid-cols-3 gap-4 border-y border-border/60 py-3.5 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Volume brut</dt>
                    <dd className="mt-1 font-semibold text-foreground tabular-nums">
                      {fmtDt(kpis.totalAmount)}{" "}
                      <span className="font-normal text-muted-foreground">DT</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Flux exclus</dt>
                    <dd className="mt-1 font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                      − {fmtDt(kpis.nonRevenueAmount)}{" "}
                      <span className="font-normal text-muted-foreground">DT</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Taux monétisé</dt>
                    <dd className="mt-1 font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {fmtShare(kpis.revenueRate)}
                    </dd>
                  </div>
                </dl>

                {/* Whisper-quiet secondary figures */}
                <dl className="grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Transactions</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {fmtCount(kpis.totalCount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Ticket moyen</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {kpis.revenueCount > 0 ? `${fmtDt(averageTicket)} DT` : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Canaux actifs</dt>
                    <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                      {activeChannelCount} / {counts.all}
                    </dd>
                  </div>
                </dl>
              </>
            )}
          </div>

          {/* Full-width interactive Sankey: six columns need room for every label. */}
          <div className="min-w-0">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Flux monétaire · du volume traité au revenu net</span>
              <span className="flex items-center gap-2">
                {focusedFamilyLabel && (
                  <button
                    type="button"
                    onClick={() => selectFamily(null)}
                    aria-label={`Retirer le filtre ${chartFilterLabel}`}
                    className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 px-2 py-0.5 text-foreground hover:bg-muted"
                  >
                    {chartFilterLabel}
                    <X className="size-3" aria-hidden />
                  </button>
                )}
                {!loading && kpis.nonRevenueAmount > 0 && (
                  <span className="tabular-nums text-amber-600 dark:text-amber-400">
                    {fmtShare(kpis.nonRevenueRate)} exclu
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSankeyExpanded((current) => !current)}
                  aria-pressed={sankeyExpanded}
                  aria-label="Agrandir le flux monétaire"
                  className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                >
                  {sankeyExpanded ? (
                    <Minimize2 className="size-3.5" aria-hidden />
                  ) : (
                    <Maximize2 className="size-3.5" aria-hidden />
                  )}
                </button>
              </span>
            </div>
            {loading ? (
              <div className="h-[320px] animate-pulse rounded-xl bg-muted/30" />
            ) : kpis.totalAmount <= 0 ? (
              <div className="flex h-[320px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                Aucun flux monétaire sur la période.
              </div>
            ) : (
              <EChart
                option={sankeyOption}
                height={sankeyExpanded ? 560 : 320}
                onClick={onSankeyClick}
              />
            )}
          </div>
        </div>
      </section>

      {/* ─── 2. Unified Financial Statement ──────────────────────────────────────── */}
      <section aria-label="État détaillé des canaux" className="space-y-4">
        {/* Slim statement toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-border/80 bg-muted/30 p-0.5 text-xs"
              role="tablist"
              aria-label="Présentation de l'état"
            >
              <TabButton
                active={viewMode === "summary"}
                onClick={() => setViewMode("summary")}
                label="Par ligne métier"
              />
              <TabButton
                active={viewMode === "ledger"}
                onClick={() => setViewMode("ledger")}
                label="Grand Livre"
              />
            </div>

            {viewMode === "summary" && hasSpecSlices && (
              <div
                className="inline-flex flex-wrap items-center gap-1 text-xs"
                role="group"
                aria-label="Filtrer par famille"
              >
                <PillToggle
                  active={focusedFamilyId === null}
                  onClick={() => selectFamily(null)}
                  label="Toutes"
                />
                {familyGroups.map((group) => (
                  <PillToggle
                    key={group.id}
                    active={focusedFamilyId === group.id}
                    onClick={() => selectFamily(focusedFamilyId === group.id ? null : group.id)}
                    label={group.label}
                  />
                ))}
              </div>
            )}

            {viewMode === "ledger" && (
              <div
                className="inline-flex rounded-lg border border-border/80 p-0.5 text-xs"
                role="group"
                aria-label="Type Recharge"
              >
                <PillToggle
                  active={typeFilter === "all"}
                  onClick={() => setTypeFilter("all")}
                  label="Tous"
                />
                <PillToggle
                  active={typeFilter === "revenue"}
                  onClick={() => setTypeFilter("revenue")}
                  label="Revenu"
                />
                <PillToggle
                  active={typeFilter === "non-revenue"}
                  onClick={() => setTypeFilter("non-revenue")}
                  label="Non-revenu"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PillToggle
              active={activeOnly}
              onClick={() => setActiveOnly((cur) => !cur)}
              label={activeOnly ? "Actifs uniquement" : "Inclure inactifs"}
            />
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un canal"
                aria-label="Rechercher un canal"
                className="h-8 w-40 rounded-lg border border-border/80 bg-background pr-2.5 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring sm:w-48"
              />
            </div>
            <button
              type="button"
              onClick={() => (viewMode === "summary" ? exportSpecCsv() : exportCsv(listedRows))}
              disabled={!hasData}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <Download className="size-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Statement Surface */}
        {viewMode === "summary" ? (
          <div className="overflow-x-auto border-y border-border/80">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/70 text-xs text-muted-foreground">
                  <th className="py-2.5 pr-4 text-left font-normal">Ligne / Canal</th>
                  <th className="w-28 px-3 py-2.5 text-left font-normal">Classification</th>
                  <th className="w-28 px-3 py-2.5 text-right font-normal">Transactions</th>
                  <th className="hidden w-28 px-3 py-2.5 text-right font-normal md:table-cell">
                    Ticket moyen
                  </th>
                  <th className="hidden w-24 px-3 py-2.5 text-right font-normal sm:table-cell">
                    Part brut
                  </th>
                  <th className="w-36 py-2.5 pl-3 text-right font-normal">Montant (DT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {loading ? (
                  Array.from({ length: 8 }).map((_, index) => (
                    <tr key={index}>
                      <td colSpan={6} className="py-3">
                        <div className="h-4 w-full animate-pulse rounded bg-muted/40" />
                      </td>
                    </tr>
                  ))
                ) : hasSpecSlices && visibleFamilies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                      Aucun canal ne correspond à la recherche.
                    </td>
                  </tr>
                ) : hasSpecSlices ? (
                  visibleFamilies.map((group) => (
                    <StatementFamilyBlock
                      key={group.id}
                      group={group}
                      grossTotal={kpis.totalAmount}
                      activeOnly={activeOnly}
                      needle={needle}
                      collapsedSections={collapsedSections}
                      expandedChannel={expandedChannel}
                      channelByName={channelByName}
                      onToggleSection={toggleSection}
                      onToggleChannel={toggleChannel}
                    />
                  ))
                ) : listedRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                      Aucun canal pour ce filtre.
                    </td>
                  </tr>
                ) : (
                  listedRows.map((channel) => (
                    <StatementChannelRow
                      key={channel.name}
                      name={channel.name}
                      isRevenue={channel.isRevenue}
                      count={channel.count}
                      amount={channel.amount}
                      grossTotal={kpis.totalAmount}
                      indented={false}
                      expanded={expandedChannel === channel.name}
                      fullChannel={channel}
                      onToggle={() => toggleChannel(channel.name)}
                    />
                  ))
                )}
              </tbody>
              {!loading && kpis.totalCount > 0 && (
                <tfoot className="border-t-2 border-foreground/20">
                  <tr className="text-xs text-muted-foreground">
                    <td className="pt-3 pb-1 pr-4 font-medium text-foreground" colSpan={2}>
                      Volume brut (toutes lignes)
                    </td>
                    <td className="px-3 pt-3 pb-1 text-right tabular-nums">
                      {fmtCount(kpis.totalCount)}
                    </td>
                    <td className="hidden px-3 pt-3 pb-1 text-right tabular-nums md:table-cell">
                      —
                    </td>
                    <td className="hidden px-3 pt-3 pb-1 text-right tabular-nums sm:table-cell">
                      100,0 %
                    </td>
                    <td className="pt-3 pb-1 pl-3 text-right font-medium text-foreground tabular-nums">
                      {fmtDt(kpis.totalAmount)}
                    </td>
                  </tr>
                  <tr className="text-xs text-amber-600 dark:text-amber-400">
                    <td className="py-1 pr-4" colSpan={2}>
                      Moins : flux non-revenu (exclus)
                    </td>
                    <td className="px-3 py-1 text-right tabular-nums">
                      {fmtCount(kpis.nonRevenueCount)}
                    </td>
                    <td className="hidden px-3 py-1 text-right md:table-cell">—</td>
                    <td className="hidden px-3 py-1 text-right tabular-nums sm:table-cell">
                      {fmtShare(kpis.nonRevenueRate)}
                    </td>
                    <td className="py-1 pl-3 text-right tabular-nums">
                      − {fmtDt(kpis.nonRevenueAmount)}
                    </td>
                  </tr>
                  <tr className="border-t border-border/70 text-sm font-semibold text-foreground">
                    <td className="py-3 pr-4" colSpan={2}>
                      Revenu net monétisé
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {fmtCount(kpis.revenueCount)}
                    </td>
                    <td className="hidden px-3 py-3 text-right text-xs font-normal text-muted-foreground tabular-nums md:table-cell">
                      {kpis.revenueCount > 0 ? `${fmtDt(averageTicket)} DT` : "—"}
                    </td>
                    <td className="hidden px-3 py-3 text-right text-xs text-emerald-600 tabular-nums sm:table-cell dark:text-emerald-400">
                      {fmtShare(kpis.revenueRate)}
                    </td>
                    <td className="py-3 pl-3 text-right tabular-nums">
                      {fmtDt(kpis.revenueAmount)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">DT</span>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <div className="overflow-hidden border-y border-border/80">
            <div ref={ledgerScrollRef} className="max-h-[38rem] overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="sticky top-0 z-10 border-b border-border/70 bg-background text-xs text-muted-foreground">
                    <SortHeader title="Canal" field="name" currentSort={sort} onSort={toggleSort} />
                    <th className="w-28 px-3 py-2.5 text-left font-normal">Classification</th>
                    <SortHeader
                      title="Transactions"
                      field="count"
                      currentSort={sort}
                      onSort={toggleSort}
                      align="right"
                    />
                    <th className="hidden w-28 px-3 py-2.5 text-right font-normal md:table-cell">
                      Ticket moyen
                    </th>
                    <th className="hidden w-24 px-3 py-2.5 text-right font-normal sm:table-cell">
                      Part brut
                    </th>
                    <SortHeader
                      title="Montant (DT)"
                      field="amount"
                      currentSort={sort}
                      onSort={toggleSort}
                      align="right"
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {loading ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index}>
                        <td colSpan={6} className="py-3">
                          <div className="h-4 w-full animate-pulse rounded bg-muted/40" />
                        </td>
                      </tr>
                    ))
                  ) : listedRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                        Aucun canal pour ce filtre.
                        {(search || typeFilter !== "all" || activeOnly) && (
                          <button
                            type="button"
                            className="ml-2 font-medium text-foreground underline"
                            onClick={() => {
                              setSearch("");
                              setTypeFilter("all");
                              setActiveOnly(false);
                            }}
                          >
                            Réinitialiser
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    <>
                      {padTop > 0 && (
                        <tr aria-hidden>
                          <td colSpan={6} style={{ height: padTop, padding: 0 }} />
                        </tr>
                      )}
                      {renderedLedger.map((entry) =>
                        entry.kind === "group" ? (
                          <tr key={`group-${entry.label}`} className="bg-muted/30">
                            <td colSpan={6} className="p-0">
                              <button
                                type="button"
                                aria-expanded={!collapsedLedgerGroups.has(entry.label)}
                                onClick={() =>
                                  setCollapsedLedgerGroups((current) => {
                                    const next = new Set(current);
                                    if (next.has(entry.label)) next.delete(entry.label);
                                    else next.add(entry.label);
                                    return next;
                                  })
                                }
                                className="flex w-full items-center gap-2 py-2 pr-3 pl-1 text-left text-xs hover:bg-muted/40"
                              >
                                <ChevronRight
                                  className={cn(
                                    "size-3.5 text-muted-foreground transition-transform",
                                    !collapsedLedgerGroups.has(entry.label) && "rotate-90",
                                  )}
                                />
                                <span className="font-semibold text-foreground">{entry.label}</span>
                                <span className="text-muted-foreground tabular-nums">
                                  {entry.channels} canaux
                                </span>
                                <span className="ml-auto font-semibold text-foreground tabular-nums">
                                  {fmtDt(entry.amount)} DT
                                </span>
                              </button>
                            </td>
                          </tr>
                        ) : (
                          <StatementChannelRow
                            key={entry.channel.name}
                            name={entry.channel.name}
                            isRevenue={entry.channel.isRevenue}
                            count={entry.channel.count}
                            amount={entry.channel.amount}
                            grossTotal={kpis.totalAmount}
                            indented
                            expanded={expandedChannel === entry.channel.name}
                            fullChannel={entry.channel}
                            onToggle={() => toggleChannel(entry.channel.name)}
                          />
                        ),
                      )}
                      {padBottom > 0 && (
                        <tr aria-hidden>
                          <td colSpan={6} style={{ height: padBottom, padding: 0 }} />
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
});

function StatementFamilyBlock({
  group,
  grossTotal,
  activeOnly,
  needle,
  collapsedSections,
  expandedChannel,
  channelByName,
  onToggleSection,
  onToggleChannel,
}: {
  group: RevenueFamilyGroup;
  grossTotal: number;
  activeOnly: boolean;
  needle: string;
  collapsedSections: ReadonlySet<string>;
  expandedChannel: string | null;
  channelByName: ReadonlyMap<string, RevenueChannelRowOutput>;
  onToggleSection: (ref: string) => void;
  onToggleChannel: (name: string) => void;
}) {
  const familyShare = grossTotal > 0 ? (group.totalAmount / grossTotal) * 100 : 0;
  const familyTicket = group.totalCount > 0 ? group.totalAmount / group.totalCount : 0;

  return (
    <>
      {/* Family band */}
      <tr className="bg-muted/35">
        <td className="py-2.5 pr-4 pl-2 text-xs font-semibold text-foreground" colSpan={2}>
          <span>{group.label}</span>
          <span className="ml-2 font-normal text-muted-foreground">§{group.ref}</span>
        </td>
        <td className="px-3 py-2.5 text-right text-xs font-medium text-foreground tabular-nums">
          {fmtCount(group.totalCount)}
        </td>
        <td className="hidden px-3 py-2.5 text-right text-xs text-muted-foreground tabular-nums md:table-cell">
          {group.totalCount > 0 ? `${fmtDt(familyTicket)} DT` : "—"}
        </td>
        <td className="hidden px-3 py-2.5 text-right text-xs text-muted-foreground tabular-nums sm:table-cell">
          {fmtShare(familyShare)}
        </td>
        <td className="py-2.5 pr-2 pl-3 text-right text-xs font-semibold text-foreground tabular-nums">
          {fmtDt(group.totalAmount)}
        </td>
      </tr>

      {/* Spec line sections */}
      {group.sections.map((section) => (
        <StatementSectionRows
          key={section.ref}
          section={section}
          showSubheader={group.sections.length > 1}
          grossTotal={grossTotal}
          activeOnly={activeOnly}
          needle={needle}
          collapsed={collapsedSections.has(section.ref)}
          expandedChannel={expandedChannel}
          channelByName={channelByName}
          onToggleSection={() => onToggleSection(section.ref)}
          onToggleChannel={onToggleChannel}
        />
      ))}
    </>
  );
}

function StatementSectionRows({
  section,
  showSubheader,
  grossTotal,
  activeOnly,
  needle,
  collapsed,
  expandedChannel,
  channelByName,
  onToggleSection,
  onToggleChannel,
}: {
  section: RevenueSection;
  showSubheader: boolean;
  grossTotal: number;
  activeOnly: boolean;
  needle: string;
  collapsed: boolean;
  expandedChannel: string | null;
  channelByName: ReadonlyMap<string, RevenueChannelRowOutput>;
  onToggleSection: () => void;
  onToggleChannel: (name: string) => void;
}) {
  const rows = useMemo(() => {
    const sorted = [...section.rows].sort((a, b) => b.amount - a.amount);
    return sorted.filter((row) => {
      if (needle && !row.name.toLowerCase().includes(needle)) return false;
      if (activeOnly && !needle && row.count === 0 && row.amount === 0) return false;
      return true;
    });
  }, [section.rows, activeOnly, needle]);

  // While searching, a section without a matching channel would only show unfiltered totals.
  if (needle && rows.length === 0) return null;

  const sectionShare = grossTotal > 0 ? (section.totalAmount / grossTotal) * 100 : 0;
  const sectionTicket = section.totalCount > 0 ? section.totalAmount / section.totalCount : 0;
  const isOpen = needle.length > 0 || !collapsed;

  return (
    <>
      {showSubheader && (
        <tr className="bg-muted/15">
          <td className="py-2 pr-4 pl-4 text-xs font-medium text-foreground" colSpan={2}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={onToggleSection}
              className="inline-flex items-center gap-1.5 text-left hover:underline"
            >
              <ChevronRight
                className={cn(
                  "size-3 text-muted-foreground transition-transform",
                  isOpen && "rotate-90",
                )}
              />
              <span>{section.label}</span>
              <span className="text-[11px] font-normal text-muted-foreground">§{section.ref}</span>
            </button>
          </td>
          <td className="px-3 py-2 text-right text-xs text-muted-foreground tabular-nums">
            {fmtCount(section.totalCount)}
          </td>
          <td className="hidden px-3 py-2 text-right text-xs text-muted-foreground tabular-nums md:table-cell">
            {section.totalCount > 0 ? `${fmtDt(sectionTicket)} DT` : "—"}
          </td>
          <td className="hidden px-3 py-2 text-right text-xs text-muted-foreground tabular-nums sm:table-cell">
            {fmtShare(sectionShare)}
          </td>
          <td className="py-2 pr-2 pl-3 text-right text-xs font-medium text-foreground tabular-nums">
            {fmtDt(section.totalAmount)}
          </td>
        </tr>
      )}

      {isOpen &&
        rows.map((row) => (
          <StatementChannelRow
            key={`${section.ref}-${row.name}-${row.isRevenue}`}
            name={row.name}
            isRevenue={row.isRevenue}
            count={row.count}
            amount={row.amount}
            sqlCondition={row.condition}
            grossTotal={grossTotal}
            indented
            expanded={expandedChannel === row.name}
            fullChannel={channelByName.get(row.name) ?? null}
            onToggle={() => onToggleChannel(row.name)}
          />
        ))}
    </>
  );
}

function StatementChannelRow({
  name,
  isRevenue,
  count,
  amount,
  sqlCondition,
  grossTotal,
  indented,
  expanded,
  fullChannel,
  onToggle,
}: {
  name: string;
  isRevenue: boolean;
  count: number;
  amount: number;
  /** Predicate of the displayed slice; falls back to the merged channel definition. */
  sqlCondition?: string;
  grossTotal: number;
  indented: boolean;
  expanded: boolean;
  fullChannel: RevenueChannelRowOutput | null;
  onToggle: () => void;
}) {
  const idle = count === 0 && amount === 0;
  const ticket = count > 0 ? amount / count : 0;
  const shareOfGross = grossTotal > 0 ? (amount / grossTotal) * 100 : 0;

  return (
    <Fragment>
      <tr
        className={cn(
          "transition-colors hover:bg-muted/25",
          expanded && "bg-muted/30",
          idle && "text-muted-foreground",
        )}
      >
        <td className={cn("py-2 pr-4 text-xs", indented ? "pl-8" : "pl-2")}>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggle}
            className="inline-flex items-center gap-1.5 text-left font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronRight
              className={cn(
                "size-3 shrink-0 text-muted-foreground transition-transform",
                expanded && "rotate-90",
              )}
            />
            <span>{name}</span>
          </button>
        </td>
        <td className="px-3 py-2 text-xs">
          <span
            className={cn(
              "font-medium",
              idle
                ? "text-muted-foreground"
                : isRevenue
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400",
            )}
          >
            {idle ? "Inactif" : isRevenue ? "Revenu" : "Non Revenu"}
          </span>
        </td>
        <td className="px-3 py-2 text-right text-xs tabular-nums">
          {idle ? "—" : fmtCount(count)}
        </td>
        <td className="hidden px-3 py-2 text-right text-xs text-muted-foreground tabular-nums md:table-cell">
          {idle ? "—" : `${fmtDt(ticket)} DT`}
        </td>
        <td className="hidden px-3 py-2 text-right text-xs text-muted-foreground tabular-nums sm:table-cell">
          {idle ? "—" : fmtShare(shareOfGross)}
        </td>
        <td className="py-2 pr-2 pl-3 text-right text-xs font-medium text-foreground tabular-nums">
          {idle ? "—" : fmtDt(amount)}
        </td>
      </tr>
      {expanded && (
        <tr className="bg-muted/20">
          <td colSpan={6} className="py-3 pr-4 pl-10">
            <div
              role="region"
              aria-label={`Audit du canal ${name}`}
              className="space-y-2 border-l-2 border-border pl-4 text-xs"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-foreground">{revenueClassificationReason(name, isRevenue)}</p>
                <span className="text-muted-foreground">
                  {revenueClassificationShortLabel(name, isRevenue)}
                  {fullChannel && isRevenue
                    ? ` — ${fmtShare(fullChannel.shareOfRevenue)} du revenu net`
                    : ""}
                </span>
              </div>
              <p className="overflow-x-auto rounded-md border border-border/70 bg-background px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                <span className="font-sans font-semibold text-foreground">SQL :</span>{" "}
                {sqlCondition ?? getChannelSqlCondition(name)}
              </p>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "rounded-md px-3 py-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        active
          ? "bg-background text-foreground shadow-2xs"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

function PillToggle({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        active
          ? "border-foreground/30 bg-foreground text-background"
          : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

function SortHeader({
  title,
  field,
  currentSort,
  onSort,
  align = "left",
}: {
  title: string;
  field: RevenueSortField;
  currentSort: { field: RevenueSortField; asc: boolean };
  onSort: (field: RevenueSortField) => void;
  align?: "left" | "right";
}) {
  const sorted = currentSort.field === field;
  return (
    <th
      className={cn("px-3 py-2.5 font-normal", align === "right" ? "text-right" : "pl-2 text-left")}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-foreground",
          align === "right" && "ml-auto",
        )}
      >
        <span>{title}</span>
        {sorted &&
          (currentSort.asc ? (
            <ArrowUp className="size-3 text-foreground" />
          ) : (
            <ArrowDown className="size-3 text-foreground" />
          ))}
      </button>
    </th>
  );
}

function formatFreshness(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

type LedgerEntry =
  | {
      kind: "group";
      label: string;
      channels: number;
      count: number;
      amount: number;
    }
  | { kind: "row"; channel: RevenueChannelRowOutput };

function buildLedger(
  rows: RevenueChannelRowOutput[],
  collapsed: ReadonlySet<string>,
  forceOpen: boolean,
): LedgerEntry[] {
  const order: string[] = [];
  const buckets = new Map<string, RevenueChannelRowOutput[]>();
  for (const row of rows) {
    const label = ledgerFamily(row.name);
    const bucket = buckets.get(label);
    if (bucket) bucket.push(row);
    else {
      order.push(label);
      buckets.set(label, [row]);
    }
  }

  const entries: LedgerEntry[] = [];
  for (const label of order) {
    const channels = buckets.get(label) ?? [];
    const amount = channels.reduce((sum, channel) => sum + channel.amount, 0);
    const count = channels.reduce((sum, channel) => sum + channel.count, 0);
    entries.push({ kind: "group", label, channels: channels.length, count, amount });
    if (forceOpen || !collapsed.has(label)) {
      for (const channel of channels) entries.push({ kind: "row", channel });
    }
  }
  return entries;
}
