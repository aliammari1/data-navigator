"use client";

import { Loader2 } from "lucide-react";
import { memo } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { useDailyTrendChart } from "@/features/telecom/hooks/use-daily-trend-chart";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

type FetchDailyTrend = (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;

export const DailyTrendChart = memo(function DailyTrendChart({
  m,
  fetchDailyTrend,
}: {
  m: Types.ColumnMapping;
  fetchDailyTrend: FetchDailyTrend;
}) {
  const { loading, chartData } = useDailyTrendChart(m, fetchDailyTrend);

  if (loading)
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analyse multi-jours…
      </div>
    );
  if (!chartData) return null;

  const { data: d, totalTx, avgRate, avgRateClass, option } = chartData;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 text-xs flex-wrap">
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Période :</span>
          <span className="font-semibold text-foreground">
            {d[0].day} → {d[d.length - 1].day}
          </span>
        </div>
        <div className="w-px h-3 bg-border" />
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">{d.length} jours ·</span>
          <span className="font-bold text-primary tabular-nums">{fmtN(totalTx)} tx</span>
        </div>
        <div className="w-px h-3 bg-border" />
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Taux moyen :</span>
          <span className={cn("font-bold tabular-nums", avgRateClass)}>{fmtPct(avgRate)}</span>
        </div>
      </div>
      <div className="rounded-xl border border-border/50 bg-muted/10 overflow-hidden">
        <EChart option={option} height={220} />
      </div>
    </div>
  );
});
