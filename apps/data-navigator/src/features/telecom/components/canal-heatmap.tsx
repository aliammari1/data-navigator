"use client";

import { Loader2 } from "lucide-react";
import { EChart } from "@/features/telecom/components/echart";
import { useCanalHeatmap } from "@/features/telecom/hooks/use-canal-heatmap";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

type FetchCanalHourlyMatrix = (m: Types.ColumnMapping) => Promise<Types.CanalHourCell[]>;

export function CanalHeatmap({
  m,
  fetchCanalHourlyMatrix,
}: {
  m: Types.ColumnMapping;
  fetchCanalHourlyMatrix: FetchCanalHourlyMatrix;
}) {
  const { loading, data, viewMode, setViewMode, chart } = useCanalHeatmap(
    m,
    fetchCanalHourlyMatrix,
  );

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Calcul de la heatmap…
      </div>
    );
  }
  if (!data || data.length === 0 || !chart) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex rounded-lg border border-border/60 overflow-hidden text-xs">
          {(["volume", "rate"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={cn(
                "px-3 py-1.5 transition-colors",
                viewMode === mode
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {mode === "volume" ? "Volume" : "Taux de succès"}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-muted-foreground">
          {chart.canalCount} canaux · 24 heures
        </span>
      </div>
      <div className="rounded-xl border border-border/50 bg-muted/10 overflow-x-auto">
        <div style={{ minWidth: "600px" }}>
          <EChart option={chart.option} height={chart.height} />
        </div>
      </div>
    </div>
  );
}
