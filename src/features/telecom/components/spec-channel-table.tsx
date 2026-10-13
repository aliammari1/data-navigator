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
import { useEffect, useMemo, useState } from "react";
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
import { chartTheme } from "@/features/telecom/lib/chart-options";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type { SpecChRow, SpecChStatusRow } from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import { cn } from "@/shared/utils";

const STATUS_COLS = [
  {
    key: "réussie" as const,
    label: "Réussie",
    icon: "✓",
    color: "text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "annulation" as const,
    label: "Annulation",
    icon: "↩",
    color: "text-sky-600 dark:text-sky-400",
  },
  {
    key: "instance" as const,
    label: "Instance",
    icon: "⏳",
    color: "text-orange-600 dark:text-orange-400",
  },
  { key: "échec" as const, label: "Échec", icon: "✗", color: "text-red-600 dark:text-red-400" },
] as const;

export function SpecChannelTable({
  channels,
  dateFrom,
  dateTo,
  title,
  fetchSpecChannelStats,
  fetchSpecCanalStatusMatrix,
}: {
  channels: ChannelDef[];
  dateFrom: string;
  dateTo: string;
  title?: string;
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>;
  fetchSpecCanalStatusMatrix?: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecChStatusRow[]>;
}) {
  const [data, setData] = useState<{ rows: SpecChRow[]; total: SpecChRow } | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<SpecChStatusRow[] | null>(null);
  const [statusOpen, setStatusOpen] = useState(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: channels is a stable module-level constant
  useEffect(() => {
    let cancelled = false;
    const label = channels.map((c) => c.name).join(", ");

    setLoading(true);
    setData(null);
    setStatusData(null);

    const timeoutId = setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 30000);

    fetchSpecChannelStats(channels, dateFrom, dateTo)
      .then((d) => {
        clearTimeout(timeoutId);
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        clearTimeout(timeoutId);
        console.error("[SpecChannelTable] failed", label, err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    if (fetchSpecCanalStatusMatrix) {
      fetchSpecCanalStatusMatrix(channels, dateFrom, dateTo)
        .then((d) => {
          if (!cancelled) setStatusData(d);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [dateFrom, dateTo, fetchSpecChannelStats, fetchSpecCanalStatusMatrix]);

  const sorted = useMemo(() => {
    if (!data) return [];
    return [...data.rows].sort((a, b) => b.nombre - a.nombre);
  }, [data]);

  const maxNombre = useMemo(() => {
    if (!sorted.length) return 1;
    return Math.max(...sorted.map((r) => r.nombre), 1);
  }, [sorted]);

  const activeChannels = useMemo(() => {
    if (!data) return 0;
    return data.rows.filter((r) => r.nombre > 0).length;
  }, [data]);

  const topChannel = sorted[0];
  const top3Share = useMemo(() => {
    if (!data || !sorted.length) return 0;
    return (
      (sorted.slice(0, 3).reduce((a, r) => a + r.nombre, 0) / Math.max(data.total.nombre, 1)) * 100
    );
  }, [data, sorted]);

  const hasData = Boolean(data && data.total.nombre > 0);

  const channelBarOption = useMemo(() => {
    if (!data || data.total.nombre === 0 || !sorted.length) return null;
    const t = chartTheme();
    const active = sorted.filter((r) => r.nombre > 0);
    const displayList = active.length > 0 ? active : sorted;

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        backgroundColor: t.tooltipBg,
        borderColor: t.tooltipBorder,
        textStyle: { color: t.tooltipText, fontSize: 11 },
        axisPointer: { type: "shadow" },
        formatter: (params: Array<{ name: string; value: number }>) => {
          const p = params[0];
          if (!p) return "";
          const row = data.rows.find((r) => r.canal === p.name);
          const pct =
            data.total.nombre > 0 ? ((p.value / data.total.nombre) * 100).toFixed(1) : "0.0";
          return `<b>${p.name}</b><br/>Transactions : <b>${fmtN(p.value)}</b> (${pct}%)<br/>Montant : <b>${fmtAmount(row?.montant ?? 0)} DT</b>`;
        },
      },
      grid: { left: 8, right: 48, top: 10, bottom: 8, containLabel: true },
      xAxis: {
        type: "value",
        axisLabel: { color: t.axisDim, fontSize: 9 },
        splitLine: { lineStyle: { color: t.splitLine } },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: "category",
        data: displayList.map((r) => r.canal),
        axisLabel: { color: t.axisFg, fontSize: 10, width: 85, overflow: "truncate" },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      series: [
        {
          name: "Transactions",
          type: "bar",
          data: displayList.map((r) => ({
            value: r.nombre,
            itemStyle: {
              color:
                r.nombre === 0
                  ? t.neutralBar
                  : {
                      type: "linear",
                      x: 0,
                      y: 0,
                      x2: 1,
                      y2: 0,
                      colorStops: [
                        { offset: 0, color: t.primary },
                        { offset: 1, color: t.ai },
                      ],
                    },
              borderRadius: [0, 4, 4, 0],
            },
          })),
          barMaxWidth: 16,
          label: {
            show: true,
            position: "right",
            color: t.legendText,
            fontSize: 9,
            formatter: (p: { value: number }) => (p.value > 0 ? fmtN(p.value) : ""),
          },
        },
      ],
    };
  }, [data, sorted]);

  // Status totals for the footer row
  const statusTotals = useMemo(
    () =>
      statusData
        ? {
            réussie: statusData.reduce((s, r) => s + r.réussie, 0),
            annulation: statusData.reduce((s, r) => s + r.annulation, 0),
            instance: statusData.reduce((s, r) => s + r.instance, 0),
            échec: statusData.reduce((s, r) => s + r.échec, 0),
            total: statusData.reduce((s, r) => s + r.total, 0),
          }
        : null,
    [statusData],
  );

  // Status Donut Option
  const statusDonutOption = useMemo(() => {
    if (!statusTotals || statusTotals.total === 0) return null;
    const t = chartTheme();
    const successRate = ((statusTotals.réussie / statusTotals.total) * 100).toFixed(1);

    const slices = [
      { name: "Réussie", value: statusTotals.réussie, color: "#10b981" },
      { name: "Annulation", value: statusTotals.annulation, color: "#0284c7" },
      { name: "Instance", value: statusTotals.instance, color: "#f97316" },
      { name: "Échec", value: statusTotals.échec, color: "#ef4444" },
    ].filter((s) => s.value > 0);

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        backgroundColor: t.tooltipBg,
        borderColor: t.tooltipBorder,
        textStyle: { color: t.tooltipText, fontSize: 11 },
        formatter: (p: { name: string; value: number; percent: number }) => {
          return `<b>${p.name}</b><br/>Volume : <b>${fmtN(p.value)}</b> (${p.percent.toFixed(1)}%)`;
        },
      },
      legend: {
        orient: "horizontal",
        bottom: 0,
        textStyle: { color: t.legendText, fontSize: 10 },
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 10,
      },
      series: [
        {
          name: "Statut",
          type: "pie",
          radius: ["46%", "70%"],
          center: ["50%", "44%"],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 4,
            borderColor: t.pieBorder,
            borderWidth: 2,
          },
          label: {
            show: true,
            position: "center",
            formatter: `{val|${successRate}%}\n{lbl|Réussie}`,
            rich: {
              val: {
                fontSize: 16,
                fontWeight: "bold",
                color: t.success,
                lineHeight: 22,
              },
              lbl: {
                fontSize: 9,
                color: t.axisDim,
              },
            },
          },
          data: slices.map((s) => ({
            name: s.name,
            value: s.value,
            itemStyle: { color: s.color },
          })),
        },
      ],
    };
  }, [statusTotals]);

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
                {sorted.map((row) => {
                  const pct = (row.nombre / maxNombre) * 100;
                  return (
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
                            style={{ width: `${pct}%` }}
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
                  );
                })}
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
                height={Math.max(sorted.length * 28 + 24, 180)}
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
                {fmtPct((statusTotals.réussie / Math.max(statusTotals.total, 1)) * 100)} réussite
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
                        {STATUS_COLS.map((s) => (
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
                          {STATUS_COLS.map((s) => (
                            <TableCell
                              key={s.key}
                              className={cn(
                                "px-2.5 py-2 text-right tabular-nums font-semibold",
                                s.color,
                              )}
                            >
                              {row[s.key] > 0 ? (
                                fmtN(row[s.key])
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
                        {STATUS_COLS.map((s) => (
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
