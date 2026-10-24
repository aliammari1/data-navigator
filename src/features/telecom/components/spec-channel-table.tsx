"use client";

import {
  AlertTriangle,
  BarChart2,
  ChevronDown,
  ChevronRight,
  Loader2,
  PieChart,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EChart } from "@/features/telecom/components/echart";
import { useSpecChannelTable } from "@/features/telecom/hooks/use-spec-channel-table";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type {
  FetchSpecChannelStatsOptions,
  SpecChRow,
  SpecChStatusRow,
} from "@/features/telecom/lib/telecom-data-types";
import { chartHeightForRows } from "@/features/telecom/lib/telecom-presentation";
import { cn } from "@/shared/utils";

export function SpecChannelTable({
  channels = [],
  dateFrom,
  dateTo,
  title,
  fetchSpecChannelStats,
  fetchSpecCanalStatusMatrix,
  channelStatsOptions,
}: {
  channels?: ChannelDef[];
  dateFrom: string;
  dateTo: string;
  title?: string;
  channelStatsOptions?: FetchSpecChannelStatsOptions;
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
    options?: FetchSpecChannelStatsOptions,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>;
  fetchSpecCanalStatusMatrix?: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecChStatusRow[]>;
}) {
  const { loading, data, statusData, model } = useSpecChannelTable(
    channels,
    dateFrom,
    dateTo,
    fetchSpecChannelStats,
    fetchSpecCanalStatusMatrix,
    channelStatsOptions,
  );
  const {
    activeChannels,
    topChannel,
    top3Share,
    hasData,
    statusPresentation,
    statusTotals,
    channelBarOption,
    statusDonutOption,
    volumeRows,
    sorted,
  } = model;
  const statusColumns = statusPresentation.columns;
  const [statusOpen, setStatusOpen] = useState(true);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Chargement des données…
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-4">
      {/* Optional sub-title */}
      {title && (
        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-border/60" />
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-2">
            {title}
          </span>
          <div className="flex-1 h-px bg-border/60" />
        </div>
      )}

      {/* KPI mini-cards */}
      {hasData && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            {
              label: "Transactions Totales",
              value: fmtN(data.total.nombre),
              sub: "réussies",
              color: "text-indigo-600 dark:text-indigo-400",
              border: "border-indigo-500/20",
              bg: "bg-indigo-500/8",
            },
            {
              label: "Montant Total",
              value: fmtAmount(data.total.montant),
              sub: "DT",
              color: "text-emerald-600 dark:text-emerald-400",
              border: "border-emerald-500/20",
              bg: "bg-emerald-500/8",
            },
            {
              label: "Canal Principal",
              value: topChannel?.canal ?? "—",
              sub: topChannel ? `${fmtN(topChannel.nombre)} tx` : "",
              color: "text-amber-600 dark:text-amber-400",
              border: "border-amber-500/20",
              bg: "bg-amber-500/8",
            },
            {
              label: "Canaux Actifs",
              value: `${activeChannels} / ${data.rows.length}`,
              sub: sorted.length > 3 ? `Top 3 = ${top3Share.toFixed(0)}%` : "",
              color: "text-violet-600 dark:text-violet-400",
              border: "border-violet-500/20",
              bg: "bg-violet-500/8",
            },
          ].map((k) => (
            <div key={k.label} className={cn("rounded-xl border p-3 space-y-0.5", k.border, k.bg)}>
              <div
                className={cn("text-base font-bold leading-tight tabular-nums truncate", k.color)}
              >
                {k.value}
              </div>
              <div className="text-[10px] text-muted-foreground">{k.label}</div>
              {k.sub && <div className="text-[9px] text-muted-foreground">{k.sub}</div>}
            </div>
          ))}
        </div>
      )}

      {/* ── Section 1: Volumes et Montants par Canal (Side-by-side Table + Chart) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Table on the left */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-xl border border-border/50 bg-card/60 overflow-hidden shadow-xs",
            channelBarOption ? "lg:col-span-7" : "lg:col-span-12",
          )}
        >
          <div className="overflow-x-auto">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-b border-border/50 bg-muted/40">
                  <TableHead className="text-left px-3.5 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider">
                    CANAL
                  </TableHead>
                  <TableHead className="text-right px-3.5 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">
                    Nombre Total
                  </TableHead>
                  <TableHead className="w-24 px-2 py-2.5 hidden sm:table-cell" />
                  <TableHead className="text-right px-3.5 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">
                    Montant Total (DT)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {volumeRows.map((row) => (
                  <TableRow
                    key={row.canal}
                    className="border-b border-border/20 last:border-0 transition-colors hover:bg-muted/20 even:bg-muted/5"
                  >
                    <TableCell className="px-3.5 py-2 font-medium text-foreground">
                      {row.canal}
                    </TableCell>
                    <TableCell className="px-3.5 py-2 text-right tabular-nums font-semibold text-foreground">
                      {row.nombre > 0 ? (
                        fmtN(row.nombre)
                      ) : (
                        <span className="text-muted-foreground/35 font-normal">—</span>
                      )}
                    </TableCell>
                    <TableCell className="px-2 py-2 hidden sm:table-cell">
                      <div className="h-1.5 rounded-full bg-muted/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-indigo-500/80 to-blue-400/80 transition-all duration-500"
                          style={{ width: `${row.volumeBarPct}%` }}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="px-3.5 py-2 text-right tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                      {row.montant > 0 ? (
                        fmtAmount(row.montant)
                      ) : (
                        <span className="text-muted-foreground/35 font-normal">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="bg-muted/50 border-t-2 border-border/80">
                  <TableCell className="px-3.5 py-2.5 font-bold text-foreground">
                    {data.total.canal}
                  </TableCell>
                  <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-foreground">
                    {fmtN(data.total.nombre)}
                  </TableCell>
                  <TableCell className="px-2 py-2.5 hidden sm:table-cell" />
                  <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                    {fmtAmount(data.total.montant)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </div>

        {/* Chart on the right */}
        {channelBarOption && (
          <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border/50 bg-muted/10 p-3 overflow-hidden shadow-xs">
            <div className="px-1 pt-0.5 pb-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <BarChart2 className="w-3.5 h-3.5 text-primary" /> Distribution par canal
              </span>
              <span className="text-[10px] font-medium text-muted-foreground tabular-nums">
                {activeChannels} actif{activeChannels > 1 ? "s" : ""}
              </span>
            </div>
            <div className="w-full flex-1 flex flex-col justify-center min-h-[170px]">
              <EChart
                option={channelBarOption}
                height={chartHeightForRows(sorted.length, 28, 24, 180)}
                className="w-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Section 2: KPIs par statut par canal (Side-by-side Table + Donut Chart) ── */}
      {statusData && statusData.length > 0 && statusTotals && (
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => setStatusOpen((v) => !v)}
            className="flex w-full items-center gap-2 text-left group"
          >
            <div className="flex-1 h-px bg-border/60" />
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-2 select-none group-hover:text-foreground transition-colors">
              {statusOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-primary" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-primary" />
              )}
              KPIs par statut
              <span className="ml-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 normal-case">
                {fmtPct(statusPresentation.successRate)} réussite
              </span>
            </span>
            <div className="flex-1 h-px bg-border/60" />
          </button>

          {statusOpen && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
              {/* Status Table on the left */}
              <div
                className={cn(
                  "flex flex-col justify-between rounded-xl border border-border/50 bg-card/60 overflow-hidden shadow-xs",
                  statusDonutOption ? "lg:col-span-7" : "lg:col-span-12",
                )}
              >
                <div className="overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="border-b border-border/50 bg-muted/40">
                        <TableHead className="text-left px-3.5 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider">
                          CANAL
                        </TableHead>
                        {statusColumns.map((s) => (
                          <TableHead
                            key={s.key}
                            className={cn(
                              "text-right px-2.5 py-2.5 font-semibold whitespace-nowrap text-[11px]",
                              s.color,
                            )}
                          >
                            {s.icon} {s.label}
                          </TableHead>
                        ))}
                        <TableHead className="text-right px-3.5 py-2.5 font-semibold text-muted-foreground text-[11px] uppercase tracking-wider whitespace-nowrap">
                          Total
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {statusData.map((row) => (
                        <TableRow
                          key={row.canal}
                          className="border-b border-border/20 last:border-0 hover:bg-muted/20 even:bg-muted/5 transition-colors"
                        >
                          <TableCell className="px-3.5 py-2 font-medium text-foreground">
                            {row.canal}
                          </TableCell>
                          {statusColumns.map((s) => (
                            <TableCell
                              key={s.key}
                              className={cn(
                                "px-2.5 py-2 text-right tabular-nums font-semibold",
                                s.color,
                              )}
                            >
                              {(row[s.key] ?? 0) > 0 ? (
                                fmtN(row[s.key] ?? 0)
                              ) : (
                                <span className="text-muted-foreground/35 font-normal">—</span>
                              )}
                            </TableCell>
                          ))}
                          <TableCell className="px-3.5 py-2 text-right tabular-nums font-semibold text-foreground">
                            {row.total > 0 ? (
                              fmtN(row.total)
                            ) : (
                              <span className="text-muted-foreground/35 font-normal">0</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow className="bg-muted/50 border-t-2 border-border/80">
                        <TableCell className="px-3.5 py-2.5 font-bold text-foreground">
                          TOTAL (tous canaux)
                        </TableCell>
                        {statusColumns.map((s) => (
                          <TableCell
                            key={s.key}
                            className={cn(
                              "px-2.5 py-2.5 text-right tabular-nums font-bold",
                              s.color,
                            )}
                          >
                            {fmtN(statusTotals[s.key])}
                          </TableCell>
                        ))}
                        <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-foreground">
                          {fmtN(statusTotals.total)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                </div>
              </div>

              {/* Status Donut Chart on the right */}
              {statusDonutOption && (
                <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border/50 bg-muted/10 p-3 overflow-hidden shadow-xs">
                  <div className="px-1 pt-0.5 pb-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <PieChart className="w-3.5 h-3.5 text-primary" /> Répartition par statut
                    </span>
                    <span className="text-[10px] font-bold text-foreground tabular-nums">
                      {fmtN(statusTotals.total)} tx
                    </span>
                  </div>
                  <div className="w-full flex-1 flex flex-col justify-center min-h-[170px]">
                    <EChart option={statusDonutOption} height={180} className="w-full" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Insight banners */}
      {hasData && activeChannels < data.rows.length && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-700 dark:bg-amber-500/8 dark:border-amber-500/20 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-none" />
          <span>
            {data.rows.length - activeChannels} canal(aux) sans transactions sur cette période.
          </span>
        </div>
      )}
      {hasData && sorted.length > 3 && top3Share > 0 && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-700 dark:bg-indigo-500/8 dark:border-indigo-500/15 dark:text-indigo-300">
          <Sparkles className="w-3.5 h-3.5 mt-0.5 flex-none" />
          <span>
            Top 3 (
            {sorted
              .slice(0, 3)
              .map((r) => r.canal)
              .join(", ")}
            ) représentent <strong className="text-indigo-200">{top3Share.toFixed(1)}%</strong> des
            transactions.
          </span>
        </div>
      )}
      {!hasData && (
        <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
          Aucune transaction réussie trouvée pour ce canal et cette période.
        </div>
      )}
    </div>
  );
}
