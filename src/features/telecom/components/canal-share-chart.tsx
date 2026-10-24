"use client";

import { BarChart3, PieChart, Sparkles, X } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { fmtCurrencyDinars, fmtN, fmtPct } from "@/features/telecom/lib/format";
import {
  canalShareChartOption,
  revenuePieChartModel,
} from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";

type CanalShareViewMode = "volume" | "revenue";

export const CanalShareChart = memo(function CanalShareChart({
  canals,
}: {
  canals: Types.CanalSummary[];
}) {
  const [viewMode, setViewMode] = useState<CanalShareViewMode>("volume");
  const [selectedCanalKey, setSelectedCanalKey] = useState<string | null>(null);

  const topCanal = useMemo(() => {
    if (!canals || canals.length === 0) return null;
    return [...canals].sort((a, b) =>
      viewMode === "volume" ? b.total - a.total : b.amount - a.amount,
    )[0];
  }, [canals, viewMode]);

  const displayedCanals = useMemo(() => {
    if (!selectedCanalKey) return canals;
    const match = canals.find((c) => c.key === selectedCanalKey);
    return match ? [match] : canals;
  }, [canals, selectedCanalKey]);

  const chartOption = useMemo(() => {
    if (viewMode === "revenue") {
      return revenuePieChartModel(displayedCanals).option;
    }
    return canalShareChartOption(displayedCanals);
  }, [viewMode, displayedCanals]);

  if (!canals || canals.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
        Aucun canal disponible
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Top Controls: Mode switch + Leading Channel Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 p-0.5 text-xs">
          <button
            type="button"
            data-testid="mode-volume-btn"
            onClick={() => setViewMode("volume")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              viewMode === "volume"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="size-3.5" />
            <span>Volume (Tx)</span>
          </button>
          <button
            type="button"
            data-testid="mode-revenue-btn"
            onClick={() => setViewMode("revenue")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              viewMode === "revenue"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PieChart className="size-3.5" />
            <span>Revenu (TND)</span>
          </button>
        </div>

        {topCanal && (
          <div
            data-testid="leading-canal-badge"
            className="flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
          >
            <Sparkles className="size-3 shrink-0" />
            <span>
              Leader : <strong>{topCanal.label}</strong> (
              {viewMode === "volume"
                ? `${fmtPct(topCanal.share)} · ${fmtN(topCanal.total)} tx`
                : `${fmtCurrencyDinars(topCanal.amount).compact}`}
              )
            </span>
          </div>
        )}
      </div>

      {/* Interactive Channel Filter Chips */}
      <div
        data-testid="canal-filter-chips"
        className="flex flex-wrap items-center gap-1.5 px-1 py-0.5"
      >
        {selectedCanalKey && (
          <button
            type="button"
            data-testid="reset-channel-filter"
            onClick={() => setSelectedCanalKey(null)}
            className="flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground transition hover:bg-muted/80"
          >
            <X className="size-3" />
            <span>Tous les canaux</span>
          </button>
        )}
        {canals.map((c) => {
          const isSelected = selectedCanalKey === c.key;
          return (
            <button
              key={c.key}
              type="button"
              data-testid={`channel-chip-${c.key}`}
              onClick={() => setSelectedCanalKey(isSelected ? null : c.key)}
              className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                isSelected
                  ? "border-primary bg-primary/10 text-primary font-semibold shadow-xs"
                  : "border-border/70 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              <span className="truncate max-w-36">{c.label}</span>
              <span className="rounded bg-muted/60 px-1 py-0.2 font-mono text-[9px] text-foreground/80">
                {viewMode === "volume" ? fmtPct(c.share) : fmtCurrencyDinars(c.amount).compact}
              </span>
            </button>
          );
        })}
      </div>

      {/* EChart visualization container */}
      <EChart option={chartOption} height={260} />
    </div>
  );
});
