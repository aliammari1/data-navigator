"use client";

import { BarChart2, Loader2 } from "lucide-react";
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
import { fmtAmount, fmtN } from "@/features/telecom/lib/format";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type { SpecUnitAmountResult } from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export function SpecUnitAmountTable({
  channels,
  dateFrom,
  dateTo,
  fetchSpecUnitAmountStats,
}: {
  channels: ChannelDef[];
  dateFrom: string;
  dateTo: string;
  fetchSpecUnitAmountStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecUnitAmountResult>;
}) {
  const [data, setData] = useState<SpecUnitAmountResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSpecUnitAmountStats(channels, dateFrom, dateTo)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channels, dateFrom, dateTo, fetchSpecUnitAmountStats]);

  const unitBarOption = useMemo(() => {
    if (!data?.rows?.length) return null;
    const t = chartTheme();
    const rows = data.rows.filter((r) => r.nombre > 0);
    if (!rows.length) return null;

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
          const row = rows.find((r) => r.unitAmount === p.name);
          return `<b>${p.name}</b><br/>Transactions : <b>${fmtN(p.value)}</b><br/>Montant : <b>${fmtAmount(row?.montant ?? 0)} DT</b>`;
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
        data: rows.map((r) => r.unitAmount),
        axisLabel: { color: t.axisFg, fontSize: 10 },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      series: [
        {
          name: "Transactions",
          type: "bar",
          data: rows.map((r) => ({
            value: r.nombre,
            itemStyle: {
              color: {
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
            formatter: (p: { value: number }) => fmtN(p.value),
          },
        },
      ],
    };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Calcul par montant unitaire…
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
      <div
        className={cn(
          "overflow-x-auto rounded-xl border border-border bg-card/60 shadow-xs flex flex-col justify-between",
          unitBarOption ? "lg:col-span-7" : "lg:col-span-12",
        )}
      >
        <Table className="text-xs" containerLabel="Tableau des montants unitaires">
          <TableHeader>
            <TableRow className="bg-muted/40 border-b border-border/60">
              <TableHead className="px-3.5 py-2.5 text-left text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Unit Amount
              </TableHead>
              <TableHead className="px-3.5 py-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Nombre Total
              </TableHead>
              <TableHead className="px-3.5 py-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Montant Total (DT)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.rows ?? []).map((row) => (
              <TableRow
                key={row.unitAmount}
                className="border-b border-border/20 last:border-0 hover:bg-muted/20 even:bg-muted/5 transition-colors"
              >
                <TableCell className="px-3.5 py-2 font-medium text-foreground">
                  {row.unitAmount}
                </TableCell>
                <TableCell className="px-3.5 py-2 text-right tabular-nums text-foreground font-semibold">
                  {fmtN(row.nombre)}
                </TableCell>
                <TableCell className="px-3.5 py-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                  {fmtAmount(row.montant)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          {data?.total && (
            <TableFooter>
              <TableRow className="bg-muted/50 border-t-2 border-border/80">
                <TableCell className="px-3.5 py-2.5 font-bold text-foreground">TOTAL</TableCell>
                <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-foreground">
                  {fmtN(data.total.nombre)}
                </TableCell>
                <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                  {fmtAmount(data.total.montant)}
                </TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>

      {unitBarOption && (
        <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border/50 bg-muted/10 p-3 overflow-hidden shadow-xs">
          <div className="px-1 pt-0.5 pb-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <BarChart2 className="w-3.5 h-3.5 text-primary" /> Distribution par montant unitaire
            </span>
          </div>
          <div className="w-full flex-1 flex flex-col justify-center min-h-[160px]">
            <EChart
              option={unitBarOption}
              height={Math.max((data?.rows?.length ?? 1) * 28 + 24, 160)}
              className="w-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}
