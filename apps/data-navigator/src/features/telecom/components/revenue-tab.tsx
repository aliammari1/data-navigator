"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CreditCard,
  Download,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { memo, useMemo, useRef, useState } from "react";
import {
  ledgerFamily,
  type RevenueFamilyTotal,
  type RevenueSortField,
  type RevenueViewMode,
  useRevenueTab,
} from "@/features/telecom/hooks/use-revenue-tab";
import { fmtCurrencyDinars, fmtN, fmtPct } from "@/features/telecom/lib/format";
import {
  getChannelSqlCondition,
  type RevenueChannelRowOutput,
  type RevenueWaterfallItem,
  revenueClassificationReason,
} from "@/features/telecom/lib/revenue-view-model";
import type { CanalSummary, ColumnMapping } from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export interface RevenueTabProps {
  getTableName: () => string;
  mapping?: ColumnMapping;
  dateFrom?: string;
  dateTo?: string;
  canals?: CanalSummary[];
}

export const RevenueTab = memo(function RevenueTab({
  getTableName,
  mapping,
  dateFrom = "",
  dateTo = "",
  canals = [],
}: RevenueTabProps) {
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
    families,
    revenueGroupsData,
    typeFilter,
    setTypeFilter,
    search,
    setSearch,
    sort,
    toggleSort,
    reload,
    exportCsv,
  } = useRevenueTab({
    tableName: getTableName(),
    mapping,
    dateFrom,
    dateTo,
    canals,
  });

  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [activeOnly, setActiveOnly] = useState(true);
  const [collapsedFamilies, setCollapsedFamilies] = useState<ReadonlySet<string>>(new Set());
  const ledgerScrollRef = useRef<HTMLDivElement>(null);
  const kpis = viewModel.kpis;
  const avgTicket = kpis.revenueCount > 0 ? kpis.revenueAmount / kpis.revenueCount : 0;
  const activeChannelCount = viewModel.channelRows.filter(
    (channel) => channel.count > 0 || channel.amount > 0,
  ).length;
  const leaders = viewModel.topRevenueChannels.slice(0, 6);
  const leaderShare = leaders.slice(0, 2).reduce((sum, channel) => sum + channel.shareOfRevenue, 0);
  const searching = search.trim().length > 0;
  const listedRows = useMemo(() => {
    if (!activeOnly || searching) return visibleRows;
    return visibleRows.filter((channel) => channel.count > 0 || channel.amount > 0);
  }, [activeOnly, searching, visibleRows]);
  const ledger = useMemo(
    () => buildLedger(listedRows, collapsedFamilies, searching),
    [listedRows, collapsedFamilies, searching],
  );
  const rowVirtualizer = useVirtualizer({
    count: loading ? 0 : ledger.length,
    getScrollElement: () => ledgerScrollRef.current,
    estimateSize: (index) => (ledger[index]?.kind === "group" ? 36 : 48),
    overscan: 12,
  });
  const virtualItems = rowVirtualizer.getVirtualItems();
  const windowed = virtualItems.length > 0 && virtualItems.length < ledger.length;
  const renderedLedger = windowed ? virtualItems.map((item) => ledger[item.index]) : ledger;
  const padTop = windowed ? virtualItems[0].start : 0;
  const padBottom = windowed
    ? rowVirtualizer.getTotalSize() - virtualItems[virtualItems.length - 1].end
    : 0;
  const listedAmount = listedRows.reduce((sum, channel) => sum + channel.amount, 0);
  const listedCount = listedRows.reduce((sum, channel) => sum + channel.count, 0);
  const hiddenInactive = visibleRows.length - listedRows.length;
  const tone = monetisationTone(kpis.revenueRate);

  const selected = useMemo(
    () => viewModel.channelRows.find((channel) => channel.name === selectedChannel) ?? null,
    [selectedChannel, viewModel.channelRows],
  );

  const selectChannel = (name: string) => {
    setSelectedChannel((current) => (current === name ? null : name));
  };

  // Shared (snapshot) overviews have no local DuckDB table: live revenue queries cannot run.
  if (!getTableName()) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-border pb-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">Revenu</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Transactions réussies par Type Recharge : TTCASH Voix, Voucher, Internet Sabba,
              Evoucher DATA, Bill Payment, Credit Transfer et Voucher For Payment (Rédemption).
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-6 text-center shadow-2xs">
          <p className="text-sm font-semibold text-foreground">
            Revenu indisponible en mode partagé
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Les KPI de revenu exigent un ensemble de données local. Ouvrez le rapport avec votre
            propre jeu de données pour consulter la ventilation Revenu / Non Revenu.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Revenu</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Transactions réussies par Type Recharge : TTCASH Voix, Voucher, Internet Sabba, Evoucher
            DATA, Bill Payment, Credit Transfer et Voucher For Payment (Rédemption).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
            {refreshing ? "Actualisation…" : lastLoadedAt ? formatFreshness(lastLoadedAt) : "—"}
          </span>
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading || refreshing}
            aria-label="Actualiser"
            className="grid size-7 place-items-center rounded-lg border border-border/80 bg-card text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-400"
        >
          <AlertTriangle className="size-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => void reload()} className="font-bold hover:underline">
            Réessayer
          </button>
        </div>
      )}

      <RevenueRibbon
        loading={loading}
        revenueAmount={kpis.revenueAmount}
        revenueCount={kpis.revenueCount}
        nonRevenueAmount={kpis.nonRevenueAmount}
        nonRevenueRate={kpis.nonRevenueRate}
        revenueRate={kpis.revenueRate}
        totalAmount={kpis.totalAmount}
        totalCount={kpis.totalCount}
        avgTicket={avgTicket}
        activeChannels={activeChannelCount}
        catalogChannels={counts.all}
        leaderShare={leaderShare}
        tone={tone}
      />

      <ViewModeSwitcher viewMode={viewMode} onChange={setViewMode} />

      {viewMode === "summary" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <div className="xl:col-span-2">
            {revenueGroupsData.length > 0 ? (
              <RevenueGroupsCard groups={revenueGroupsData} loading={loading} />
            ) : (
              <FamilyMoneyCard families={families} loading={loading} />
            )}
          </div>
          <div className="xl:col-span-3">
            <LeadersCard leaders={leaders} loading={loading} onSelect={selectChannel} />
          </div>
        </div>
      )}

      {viewMode === "waterfall" && (
        <RevenueWaterfallSection
          waterfall={waterfallData}
          loading={loading}
          revenueRate={kpis.revenueRate}
          tone={tone}
        />
      )}

      {viewMode === "ledger" && (
        <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs">
          <div className="flex flex-col gap-3 border-b border-border/80 bg-muted/15 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
                <Layers className="size-3.5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-foreground">Inventaire des canaux</h3>
                <span className="text-[10px] text-muted-foreground">
                  {listedRows.length}/{counts.all}
                  {hiddenInactive > 0 ? ` · ${hiddenInactive} sans activité masqués` : ""}
                  {" · familles repliables"}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-lg border border-border/80 bg-background p-0.5 text-xs"
                role="group"
                aria-label="Type Recharge"
              >
                <FilterButton
                  active={typeFilter === "all"}
                  onClick={() => setTypeFilter("all")}
                  label="Tous"
                />
                <FilterButton
                  active={typeFilter === "revenue"}
                  onClick={() => setTypeFilter("revenue")}
                  label="Revenu"
                />
                <FilterButton
                  active={typeFilter === "non-revenue"}
                  onClick={() => setTypeFilter("non-revenue")}
                  label="Non-revenu"
                />
              </div>
              <FilterButton
                active={activeOnly}
                onClick={() => setActiveOnly((current) => !current)}
                label="Actifs"
              />
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Canal"
                  aria-label="Rechercher un canal"
                  className="h-7 w-28 rounded-lg border border-border/80 bg-background pr-2 pl-7 text-xs text-foreground placeholder:text-muted-foreground/70 focus:ring-1 focus:ring-primary/40 focus:outline-hidden sm:w-36"
                />
              </div>
              <button
                type="button"
                onClick={() => exportCsv(listedRows)}
                disabled={!hasData}
                className="flex h-7 items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2 text-[11px] font-semibold text-muted-foreground hover:bg-muted/50 disabled:opacity-50"
              >
                <Download className="size-3" /> CSV
              </button>
            </div>
          </div>

          {selected && (
            <ChannelInspector channel={selected} onClose={() => setSelectedChannel(null)} />
          )}

          <div ref={ledgerScrollRef} className="max-h-[32rem] overflow-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="sticky top-0 z-10 border-b border-border/80 bg-card text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <SortHeader title="Canal" field="name" currentSort={sort} onSort={toggleSort} />
                  <th className="px-4 py-2.5 text-left">Type Recharge</th>
                  <SortHeader
                    title="Volume (Tx)"
                    field="count"
                    currentSort={sort}
                    onSort={toggleSort}
                  />
                  <th className="px-4 py-2.5 text-left">Part du volume</th>
                  <SortHeader
                    title="Chiffre d'Affaires"
                    field="amount"
                    currentSort={sort}
                    onSort={toggleSort}
                    align="right"
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {loading ? (
                  Array.from({ length: 6 }).map((_, index) => (
                    <tr key={index}>
                      <td colSpan={5} className="px-4 py-3">
                        <div className="h-4 w-full animate-pulse rounded-md bg-muted/40" />
                      </td>
                    </tr>
                  ))
                ) : listedRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      Aucun canal pour ce filtre.
                      {(search || typeFilter !== "all" || activeOnly) && (
                        <button
                          type="button"
                          className="ml-2 font-semibold text-primary hover:underline"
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
                        <td colSpan={5} style={{ height: padTop, padding: 0 }} />
                      </tr>
                    )}
                    {renderedLedger.map((entry) =>
                      entry.kind === "group" ? (
                        <tr key={`group-${entry.label}`} className="bg-muted/25">
                          <td colSpan={5} className="p-0">
                            <button
                              type="button"
                              aria-expanded={!collapsedFamilies.has(entry.label)}
                              onClick={() =>
                                setCollapsedFamilies((current) => {
                                  const next = new Set(current);
                                  if (next.has(entry.label)) next.delete(entry.label);
                                  else next.add(entry.label);
                                  return next;
                                })
                              }
                              className="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-muted/40"
                            >
                              <ChevronRight
                                className={cn(
                                  "size-3.5 text-muted-foreground transition-transform",
                                  !collapsedFamilies.has(entry.label) && "rotate-90",
                                )}
                              />
                              <span className="text-xs font-bold text-foreground">
                                {entry.label}
                              </span>
                              <span className="text-[10px] font-medium text-muted-foreground">
                                {entry.channels} canaux · {fmtN(entry.count)} tx
                              </span>
                              <span className="ml-auto text-xs font-bold text-foreground tabular-nums">
                                {fmtCurrencyDinars(entry.amount).full}
                              </span>
                            </button>
                          </td>
                        </tr>
                      ) : (
                        <ChannelLedgerRow
                          key={entry.channel.name}
                          channel={entry.channel}
                          selected={selectedChannel === entry.channel.name}
                          onSelect={selectChannel}
                        />
                      ),
                    )}
                    {padBottom > 0 && (
                      <tr aria-hidden>
                        <td colSpan={5} style={{ height: padBottom, padding: 0 }} />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
              {!loading && listedRows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-border/80 bg-muted/15">
                    <td className="px-4 py-2.5 text-xs font-bold" colSpan={2}>
                      Total affiché
                    </td>
                    <td className="px-4 py-2.5 text-xs font-extrabold tabular-nums">
                      {fmtN(listedCount)}
                    </td>
                    <td />
                    <td className="px-4 py-2.5 text-right text-xs font-bold tabular-nums">
                      {fmtCurrencyDinars(listedAmount).full}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
});

function FilterButton({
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
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
        active
          ? "bg-primary text-primary-foreground shadow-2xs"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

const VIEW_MODES: ReadonlyArray<{ mode: RevenueViewMode; label: string }> = [
  { mode: "summary", label: "Synthèse" },
  { mode: "waterfall", label: "Cascade" },
  { mode: "ledger", label: "Grand Livre" },
];

function ViewModeSwitcher({
  viewMode,
  onChange,
}: {
  viewMode: RevenueViewMode;
  onChange: (mode: RevenueViewMode) => void;
}) {
  return (
    <div
      className="inline-flex rounded-xl border border-border/80 bg-card p-1 text-xs shadow-2xs"
      role="tablist"
      aria-label="Perspective Revenu"
    >
      {VIEW_MODES.map(({ mode, label }) => (
        <button
          key={mode}
          type="button"
          role="tab"
          aria-selected={viewMode === mode}
          onClick={() => onChange(mode)}
          className={cn(
            "rounded-lg px-3 py-1.5 font-semibold transition-all",
            viewMode === mode
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function RevenueGroupsCard({
  groups,
  loading,
}: {
  groups: ReadonlyArray<{
    group: string;
    total: number;
    success: number;
    amount: number;
    successRate: number;
  }>;
  loading: boolean;
}) {
  const listed = [...groups]
    .filter((group) => group.amount > 0 || group.total > 0)
    .sort((a, b) => b.amount - a.amount);
  const totalAmount = listed.reduce((sum, group) => sum + group.amount, 0);

  return (
    <div className="h-full rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
      <h3 className="text-xs font-bold text-foreground">Groupes de revenu</h3>
      <p className="mt-0.5 text-[10px] text-muted-foreground">
        Montant par groupe de revenu global (REVENUE_GROUPS).
      </p>
      <ul className="mt-3 space-y-3">
        {loading ? (
          <li className="h-16 animate-pulse rounded-md bg-muted/40" />
        ) : listed.length === 0 ? (
          <li className="text-xs text-muted-foreground">Aucun montant sur la période.</li>
        ) : (
          listed.map((group) => {
            const share = totalAmount > 0 ? (group.amount / totalAmount) * 100 : 0;
            return (
              <li key={group.group}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-bold text-foreground">{group.group}</span>
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    {fmtCurrencyDinars(group.amount).full}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted/40">
                  <div className="h-full bg-emerald-500" style={{ width: `${clampPct(share)}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[10px] font-semibold tabular-nums">
                  <span className="text-emerald-500">{fmtPct(share)} du revenu</span>
                  <span className="text-muted-foreground">{fmtN(group.total)} transactions</span>
                </div>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

type Tone = "good" | "warn" | "bad";

function monetisationTone(rate: number): Tone {
  if (rate >= 99.95) return "good";
  if (rate > 0) return "warn";
  return "bad";
}

const TONE_TEXT: Record<Tone, string> = {
  good: "text-emerald-500",
  warn: "text-amber-500",
  bad: "text-rose-400",
};

function RevenueRibbon({
  loading,
  revenueAmount,
  revenueCount,
  nonRevenueAmount,
  nonRevenueRate,
  revenueRate,
  totalAmount,
  totalCount,
  avgTicket,
  activeChannels,
  catalogChannels,
  leaderShare,
  tone,
}: {
  loading: boolean;
  revenueAmount: number;
  revenueCount: number;
  nonRevenueAmount: number;
  nonRevenueRate: number;
  revenueRate: number;
  totalAmount: number;
  totalCount: number;
  avgTicket: number;
  activeChannels: number;
  catalogChannels: number;
  leaderShare: number;
  tone: Tone;
}) {
  return (
    <section
      aria-label="Indicateurs revenu"
      className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs"
    >
      <div className="grid grid-cols-1 gap-4 divide-y divide-border/60 sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
        <div className="flex flex-col justify-between space-y-2 sm:pr-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground">
              <CreditCard className="size-3.5 text-sky-400" />
              Revenu net
            </span>
            <span className="text-[10px] font-semibold text-muted-foreground/80">
              {loading ? "—" : fmtCurrencyDinars(revenueAmount).compact}
            </span>
          </div>
          <div>
            <div className="text-2xl font-black tracking-tight text-foreground tabular-nums lg:text-3xl">
              {loading ? "—" : fmtCurrencyDinars(revenueAmount).full}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Panier moyen :</span>
              <span className="font-semibold text-foreground tabular-nums">
                {loading ? "—" : fmtCurrencyDinars(avgTicket).full}
              </span>
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground/80">
            {loading ? "Chargement…" : `${fmtN(revenueCount)} transactions monétisées`}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-2 pt-3 sm:px-4 sm:pt-0">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground">
              {tone === "good" ? (
                <ShieldCheck className="size-3.5 text-emerald-400" />
              ) : (
                <ShieldAlert className="size-3.5 text-rose-400" />
              )}
              Monétisation
            </span>
            <span className="text-[10px] font-semibold text-rose-400 tabular-nums">
              {loading ? "—" : `${fmtCurrencyDinars(nonRevenueAmount).full} exclus`}
            </span>
          </div>
          <div>
            <div className="text-2xl font-black tracking-tight text-foreground tabular-nums lg:text-3xl">
              {loading ? "—" : fmtPct(revenueRate)}
            </div>
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${clampPct(revenueRate)}%` }}
              />
              <div
                className="h-full bg-rose-500"
                style={{ width: `${clampPct(nonRevenueRate)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground/80">
            <span className="font-semibold text-emerald-500">Revenu {fmtPct(revenueRate)}</span>
            <span className="font-medium text-rose-400">Non-revenu {fmtPct(nonRevenueRate)}</span>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-2 pt-3 sm:px-4 sm:pt-0">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground">
              <Layers className="size-3.5 text-indigo-400" />
              Volume total
            </span>
          </div>
          <div>
            <div className="text-2xl font-black tracking-tight text-foreground tabular-nums lg:text-3xl">
              {loading ? "—" : fmtCurrencyDinars(totalAmount).full}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-semibold text-emerald-500 tabular-nums">
                {fmtN(revenueCount)} en revenu
              </span>
              <span>•</span>
              <span className="font-medium text-rose-400 tabular-nums">
                Non-revenu {fmtCurrencyDinars(nonRevenueAmount).full}
              </span>
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground/80">
            {fmtN(totalCount)} transactions traitées
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pl-4 sm:pt-0">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
            Canaux actifs
          </span>
          <div>
            <div className="text-2xl font-black tracking-tight text-foreground tabular-nums lg:text-3xl">
              {loading ? "—" : `${activeChannels}`}
              <span className="text-base font-semibold text-muted-foreground">
                /{catalogChannels}
              </span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              2 premiers canaux :{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {leaderShare > 0 ? fmtPct(leaderShare) : "—"}
              </span>
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground/80">
            Part du revenu portée par les deux leaders
          </div>
        </div>
      </div>
    </section>
  );
}

function FamilyMoneyCard({
  families,
  loading,
}: {
  families: RevenueFamilyTotal[];
  loading: boolean;
}) {
  const listed = [...families]
    .filter((family) => family.revenue > 0 || family.excluded > 0)
    .sort((a, b) => b.revenue - a.revenue);
  const revenueTotal = listed.reduce((sum, family) => sum + family.revenue, 0);

  return (
    <div className="h-full rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
      <h3 className="text-xs font-bold text-foreground">Répartition du revenu</h3>
      <p className="mt-0.5 text-[10px] text-muted-foreground">
        Montant Revenu et Non-revenu par famille de canaux.
      </p>
      <ul className="mt-3 space-y-3">
        {loading ? (
          <li className="h-16 animate-pulse rounded-md bg-muted/40" />
        ) : listed.length === 0 ? (
          <li className="text-xs text-muted-foreground">Aucun montant sur la période.</li>
        ) : (
          listed.map((family) => {
            const share = revenueTotal > 0 ? (family.revenue / revenueTotal) * 100 : 0;
            return (
              <li key={family.label}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-bold text-foreground">{family.label}</span>
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    {fmtCurrencyDinars(family.revenue).full}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted/40">
                  <div className="h-full bg-emerald-500" style={{ width: `${clampPct(share)}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[10px] font-semibold tabular-nums">
                  <span className="text-emerald-500">{fmtPct(share)} du revenu</span>
                  {family.excluded > 0 ? (
                    <span className="text-rose-400">
                      Non-revenu {fmtCurrencyDinars(family.excluded).full}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Tout monétisé</span>
                  )}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

function LeadersCard({
  leaders,
  loading,
  onSelect,
}: {
  leaders: RevenueChannelRowOutput[];
  loading: boolean;
  onSelect: (name: string) => void;
}) {
  const maxShare = Math.max(...leaders.map((channel) => channel.shareOfRevenue), 1);
  return (
    <div className="h-full rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
      <h3 className="text-xs font-bold text-foreground">Contribution au revenu</h3>
      <p className="mt-0.5 text-[10px] text-muted-foreground">
        Canaux Type Recharge Revenu, classés par montant.
      </p>
      {loading ? (
        <div className="mt-3 h-24 animate-pulse rounded-md bg-muted/40" />
      ) : leaders.length === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">Aucun canal monétisé sur la période.</p>
      ) : (
        <ol className="mt-3 space-y-2.5">
          {leaders.map((channel, index) => (
            <li key={channel.name}>
              <button
                type="button"
                onClick={() => onSelect(channel.name)}
                className="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2 text-left"
              >
                <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-foreground">
                    {channel.name}
                  </span>
                  <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-muted/40">
                    <span
                      className="block h-full rounded-full bg-emerald-500"
                      style={{ width: `${(channel.shareOfRevenue / maxShare) * 100}%` }}
                    />
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-xs font-bold text-foreground tabular-nums">
                    {fmtCurrencyDinars(channel.amount).full}
                  </span>
                  <span className="block text-[10px] font-bold text-emerald-500 tabular-nums">
                    {fmtPct(channel.shareOfRevenue)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function RevenueWaterfallSection({
  waterfall,
  loading,
  revenueRate,
  tone,
}: {
  waterfall: RevenueWaterfallItem[];
  loading: boolean;
  revenueRate: number;
  tone: Tone;
}) {
  const gross = Math.max(waterfall.find((item) => item.category === "gross")?.amount ?? 1, 1);
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-foreground">Cascade monétaire</h3>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            Volume brut, flux exclus, puis revenu net.
          </p>
        </div>
        <span className={cn("text-xs font-bold tabular-nums", TONE_TEXT[tone])}>
          {fmtPct(revenueRate)}
        </span>
      </div>
      <div className="mt-4 space-y-3">
        {loading ? (
          <div className="h-24 animate-pulse rounded-md bg-muted/40" />
        ) : (
          waterfall.map((item) => {
            const deduction = item.category === "deduction";
            const width = Math.max((item.amount / gross) * 100, item.amount > 0 ? 2 : 0);
            return (
              <div
                key={item.id}
                className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[14rem_minmax(0,1fr)_9rem] sm:gap-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-foreground">{item.label}</p>
                  <p className="truncate text-[10px] text-muted-foreground">{item.description}</p>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted/40">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      deduction ? "bg-rose-500" : "bg-emerald-500",
                    )}
                    style={{ width: `${width}%` }}
                  />
                </div>
                <p
                  className={cn(
                    "text-xs font-bold tabular-nums sm:text-right",
                    deduction ? "text-rose-400" : "text-foreground",
                  )}
                >
                  {deduction ? "− " : ""}
                  {fmtCurrencyDinars(item.amount).full}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function ChannelInspector({
  channel,
  onClose,
}: {
  channel: RevenueChannelRowOutput;
  onClose: () => void;
}) {
  const ticket = channel.count > 0 ? channel.amount / channel.count : 0;
  return (
    <div className="border-b border-primary/20 bg-primary/5 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            <h4 className="text-xs font-bold text-primary">{channel.name}</h4>
            <TypeBadge
              revenue={channel.isRevenue}
              active={channel.count > 0 || channel.amount > 0}
            />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {revenueClassificationReason(channel.name, channel.isRevenue)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="text-primary hover:underline"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Transactions" value={fmtN(channel.count)} />
        <Metric label="Montant" value={fmtCurrencyDinars(channel.amount).full} />
        <Metric label="Ticket moyen" value={channel.count ? fmtCurrencyDinars(ticket).full : "—"} />
        <Metric
          label={channel.isRevenue ? "Part du revenu" : "Part du volume"}
          value={fmtPct(channel.isRevenue ? channel.shareOfRevenue : channel.shareOfCount)}
        />
      </dl>
      <p className="mt-3 overflow-x-auto rounded-lg border border-border/80 bg-background px-3 py-2 font-mono text-[11px] text-muted-foreground">
        <span className="font-sans font-semibold text-foreground">SQL :</span>{" "}
        {getChannelSqlCondition(channel.name)}
      </p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] text-muted-foreground">{label}</dt>
      <dd className="text-xs font-bold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

function TypeBadge({ revenue, active }: { revenue: boolean; active: boolean }) {
  if (!active) {
    return (
      <span className="rounded-md bg-muted/60 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-muted-foreground">
        Sans activité
      </span>
    );
  }
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide",
        revenue ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-400",
      )}
    >
      {revenue ? "Revenu" : "Non Revenu"}
    </span>
  );
}

function ShareMeter({
  value,
  revenue,
  active,
}: {
  value: number;
  revenue: boolean;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-28 overflow-hidden rounded-full bg-muted/40">
        <div
          className={cn(
            "h-full rounded-full",
            !active ? "bg-muted-foreground/30" : revenue ? "bg-emerald-500" : "bg-rose-500",
          )}
          style={{ width: `${clampPct(value)}%` }}
        />
      </div>
      <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
        {fmtPct(value)}
      </span>
    </div>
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
    <th className={cn("px-4 py-2.5", align === "right" ? "text-right" : "text-left")}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          "inline-flex items-center gap-1.5 transition-colors hover:text-foreground",
          align === "right" && "ml-auto",
        )}
      >
        <span>{title}</span>
        {sorted &&
          (currentSort.asc ? (
            <ArrowUp className="size-3 text-primary" />
          ) : (
            <ArrowDown className="size-3 text-primary" />
          ))}
      </button>
    </th>
  );
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 100);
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

function ChannelLedgerRow({
  channel,
  selected,
  onSelect,
}: {
  channel: RevenueChannelRowOutput;
  selected: boolean;
  onSelect: (name: string) => void;
}) {
  const active = channel.count > 0 || channel.amount > 0;
  const ticket = channel.count > 0 ? channel.amount / channel.count : 0;
  return (
    <tr className={cn("transition-colors hover:bg-muted/30", selected && "bg-primary/5")}>
      <td className="py-1.5 pr-4 pl-9">
        <button
          type="button"
          onClick={() => onSelect(channel.name)}
          aria-pressed={selected}
          className="block text-left text-xs font-semibold text-foreground underline-offset-2 hover:underline"
        >
          {channel.name}
        </button>
        <div className="text-[10px] text-muted-foreground">
          {channel.isRevenue ? "Transaction commerciale" : "Flux exclu"}
        </div>
      </td>
      <td className="px-4 py-1.5">
        <TypeBadge revenue={channel.isRevenue} active={active} />
      </td>
      <td className="px-4 py-1.5">
        <span className="text-xs font-extrabold text-foreground tabular-nums">
          {fmtN(channel.count)}
        </span>
      </td>
      <td className="px-4 py-1.5">
        <ShareMeter value={channel.shareOfCount} revenue={channel.isRevenue} active={active} />
      </td>
      <td className="px-4 py-1.5 text-right">
        <div className="text-xs font-bold text-foreground tabular-nums">
          {fmtCurrencyDinars(channel.amount).full}
        </div>
        <div className="text-[10px] text-muted-foreground tabular-nums">
          Moy: {channel.count ? fmtCurrencyDinars(ticket).full : "—"}
        </div>
      </td>
    </tr>
  );
}
