"use client";

import { BarChart2, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EChart } from "@/features/telecom/components/echart";
import { useCanalComparePanel } from "@/features/telecom/hooks/use-canal-compare-panel";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type { SpecChRow } from "@/features/telecom/lib/telecom-data-types";
import { LEVEL_PRESETS } from "@/features/telecom/lib/telecom-presentation";
import { cn } from "@/shared/utils";

export function CanalComparePanel({
  dateFrom,
  dateTo,
  fetchSpecChannelStats,
}: {
  dateFrom: string;
  dateTo: string;
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>;
}) {
  const {
    activePresetId,
    setActivePresetId,
    setSelected,
    activeGroups,
    selected,
    toggle,
    loading,
    results,
    metrics,
    barOption,
  } = useCanalComparePanel(dateFrom, dateTo, fetchSpecChannelStats);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-border/40">
        <span className="text-[10px] uppercase font-semibold text-muted-foreground mr-1">
          Échelon à comparer :
        </span>
        {LEVEL_PRESETS.map((p) => (
          <Button
            key={p.id}
            type="button"
            variant={activePresetId === p.id ? "secondary" : "outline"}
            size="sm"
            onClick={() => {
              setActivePresetId(p.id);
              setSelected(new Set([0, 1]));
            }}
            className={cn(
              "h-7 px-2.5 text-[11px]",
              activePresetId === p.id && "font-semibold shadow-xs",
            )}
          >
            {p.label}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {activeGroups.map((g, i) => {
          const sel = selected.has(i);
          return (
            <button
              key={g.label}
              type="button"
              aria-pressed={sel}
              onClick={() => toggle(i)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all duration-150",
                sel
                  ? "border-transparent text-background font-semibold"
                  : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border",
              )}
              style={sel ? { backgroundColor: g.color } : undefined}
            >
              <div
                className="w-2 h-2 rounded-full flex-none"
                style={{ backgroundColor: sel ? "rgba(0,0,0,0.3)" : g.color }}
              />
              {g.label}
            </button>
          );
        })}
        <Badge variant="outline" className="ml-auto text-[10px] font-medium">
          {selected.size} / 4 sélectionnés
        </Badge>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Comparaison en cours…
        </div>
      )}

      {!loading && results && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {barOption && (
            <div className="w-full min-w-0 rounded-xl border border-border/50 bg-muted/10 overflow-hidden">
              <div className="px-3 pt-2.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <BarChart2 className="w-3 h-3" /> Volume des transactions réussies
              </div>
              <EChart option={barOption} height={220} className="w-full" />
            </div>
          )}

          <div className="space-y-4">
            {metrics.map((metric) => (
              <div key={metric.key} className="rounded-xl border border-border/50 bg-muted/10 p-3">
                <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  {metric.label}
                </div>
                <div className="space-y-2">
                  {metric.rows.map((row) => (
                    <div key={row.label} className="space-y-0.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: row.color }}
                          />
                          {row.label}
                          {row.isLeader && (
                            <span className="text-[9px] text-primary font-bold">★</span>
                          )}
                        </span>
                        <span className="tabular-nums font-semibold">{row.formattedValue}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: row.barWidth, backgroundColor: row.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
