"use client";

import { Loader2, PieChart } from "lucide-react";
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
import { fmtN } from "@/features/telecom/lib/format";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type { SpecStatusResult } from "@/features/telecom/types";
import { cn } from "@/shared/utils";

const STATUS_COLOR: Record<string, string> = {
  Réussie: "text-emerald-600 dark:text-emerald-400",
  Annulation: "text-sky-600 dark:text-sky-400",
  "Instance (Hold + Doubt)": "text-orange-600 dark:text-orange-400",
  Échec: "text-red-600 dark:text-red-400",
  Confirmé: "text-blue-600 dark:text-blue-400",
};

const STATUS_DOT: Record<string, string> = {
  Réussie: "bg-emerald-500",
  Annulation: "bg-sky-500",
  "Instance (Hold + Doubt)": "bg-orange-500",
  Échec: "bg-red-500",
  Confirmé: "bg-blue-500",
};

export function SpecStatusTable({
  channels,
  dateFrom,
  dateTo,
  fetchSpecStatusStats,
}: {
  channels: ChannelDef[];
  dateFrom: string;
  dateTo: string;
  fetchSpecStatusStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecStatusResult>;
}) {
  const [data, setData] = useState<SpecStatusResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSpecStatusStats(channels, dateFrom, dateTo)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channels, dateFrom, dateTo, fetchSpecStatusStats]);

  const rows = data?.rows ?? [];
  const total = data?.total;

  const statusDonutOption = useMemo(() => {
    if (!rows.length) return null;
    const t = chartTheme();
    const successRow = rows.find((r) => r.status === "Réussie");
    const totalVal = total?.nombre ?? rows.reduce((s, r) => s + r.nombre, 0);
    const successRate =
      totalVal > 0 && successRow ? ((successRow.nombre / totalVal) * 100).toFixed(1) : "0.0";

    const CHART_STATUS_COLORS: Record<string, string> = {
      Réussie: "#10b981",
      Annulation: "#0284c7",
      "Instance (Hold + Doubt)": "#f97316",
      Échec: "#ef4444",
      Confirmé: "#3b82f6",
    };

    const slices = rows
      .filter((r) => r.nombre > 0)
      .map((r) => ({
        name: r.status,
        value: r.nombre,
        color: CHART_STATUS_COLORS[r.status] ?? t.primary,
      }));

    if (!slices.length) return null;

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
                fontSize: 15,
                fontWeight: "bold",
                color: t.success,
                lineHeight: 20,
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
  }, [rows, total]);

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Calcul des statuts…
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
      <div
        className={cn(
          "overflow-x-auto rounded-xl border border-border bg-card/60 shadow-xs flex flex-col justify-between",
          statusDonutOption ? "lg:col-span-7" : "lg:col-span-12",
        )}
      >
        <Table className="text-xs">
          <TableHeader>
            <TableRow className="bg-muted/40 border-b border-border/60">
              <TableHead className="px-3.5 py-2.5 text-left text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Status
              </TableHead>
              <TableHead className="px-3.5 py-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                Total Number
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const textColor = STATUS_COLOR[row.status] ?? "text-foreground";
              const dotColor = STATUS_DOT[row.status] ?? "bg-muted-foreground";
              return (
                <TableRow
                  key={row.status}
                  className="border-b border-border/20 last:border-0 hover:bg-muted/20 even:bg-muted/5 transition-colors"
                >
                  <TableCell
                    className={cn("px-3.5 py-2 font-medium flex items-center gap-2", textColor)}
                  >
                    <span className={cn("inline-block w-2 h-2 rounded-full flex-none", dotColor)} />
                    {row.status}
                  </TableCell>
                  <TableCell
                    className={cn("px-3.5 py-2 text-right tabular-nums font-semibold", textColor)}
                  >
                    {fmtN(row.nombre)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          {total && (
            <TableFooter>
              <TableRow className="bg-muted/50 border-t-2 border-border/80">
                <TableCell className="px-3.5 py-2.5 font-bold text-foreground">
                  {total.status}
                </TableCell>
                <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-foreground">
                  {fmtN(total.nombre)}
                </TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>

      {statusDonutOption && (
        <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border/50 bg-muted/10 p-3 overflow-hidden shadow-xs">
          <div className="px-1 pt-0.5 pb-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-primary" /> Répartition par statut
            </span>
            {total && (
              <span className="text-[10px] font-bold text-foreground tabular-nums">
                {fmtN(total.nombre)} tx
              </span>
            )}
          </div>
          <div className="w-full flex-1 flex flex-col justify-center min-h-[170px]">
            <EChart option={statusDonutOption} height={180} className="w-full" />
          </div>
        </div>
      )}
    </div>
  );
}
