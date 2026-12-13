"use client";

/**
 * Interactive canal explorer for the Canaux tab (presentation shell).
 * Data + chart options: `useCanalSunburstExplorer` + `channel-view-model`.
 */

import { cn } from "@dn/ui/utils";
import { type EChartsOption, echarts } from "@dn/visualization";
import ReactEChartsCore from "echarts-for-react/lib/core";
import { CheckCircle2, Clock, Layers, Loader2, RefreshCw, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { fmtN, fmtPct } from "../../domain/format";
import type { ChannelDef } from "../../domain/report-engine";
import type { SpecChStatusRow } from "../../domain/telecom-data-types";
import { useCanalSunburstChart } from "../hooks/use-canal-sunburst-chart";
import { useCanalSunburstExplorer } from "../hooks/use-canal-sunburst-explorer";

/**
 * `echarts-for-react/lib/core` is CommonJS (`exports.default`), so some CJS→ESM
 * interop modes hand back the exports object instead of the component, which
 * React rejects with "Element type is invalid ... got: object".
 */
const ReactECharts =
  (ReactEChartsCore as unknown as { default?: typeof ReactEChartsCore }).default ??
  ReactEChartsCore;

type FetchStatusMatrix = (
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
) => Promise<SpecChStatusRow[]>;

const STATUS_ICONS: Record<string, typeof CheckCircle2> = {
  réussie: CheckCircle2,
  instance: Clock,
  annulation: RefreshCw,
  annulationGeneration: RefreshCw,
  annulationRedemption: RefreshCw,
  échec: XCircle,
};

export function CanalSunburstExplorer({
  dateFrom,
  dateTo,
  fetchSpecCanalStatusMatrix,
}: {
  dateFrom: string;
  dateTo: string;
  fetchSpecCanalStatusMatrix: FetchStatusMatrix;
}) {
  const {
    loading,
    error,
    selectedId,
    setSelectedId,
    viewMode,
    setViewMode,
    rootId,
    explorer,
    option,
    statusItems,
    successRate,
  } = useCanalSunburstExplorer(dateFrom, dateTo, fetchSpecCanalStatusMatrix);

  const selectedNode = explorer?.selectedNode ?? null;
  const selectedLabel = explorer?.selectedLabel ?? "Tous les canaux";
  const selectedLevelLabel = explorer?.selectedLevelLabel ?? null;
  const status = explorer?.status ?? null;

  const { chartRef, containerRef, hasDimensions, onEvents } = useCanalSunburstChart(
    selectedNode,
    setSelectedId,
  );

  const renderedStatusItems = statusItems.map((s) => ({
    ...s,
    Icon: STATUS_ICONS[s.key] ?? CheckCircle2,
  }));

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-muted/20">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-primary" />
          <span className="text-xs font-semibold text-foreground">Explorateur de canaux</span>
          <span className="text-[10px] text-muted-foreground">
            — cliquez une section pour analyser ses statuts
          </span>
        </div>
        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 gap-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode("deep")}
            className={cn(
              "px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors",
              viewMode === "deep"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Vue Détaillée
          </button>
          <button
            type="button"
            onClick={() => setViewMode("synthetic")}
            className={cn(
              "px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors",
              viewMode === "synthetic"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Vue Synthétique
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] divide-y lg:divide-y-0 lg:divide-x divide-border">
        <div className="p-4 min-h-[320px]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                <span>Statuts</span>
                {selectedLevelLabel && (
                  <>
                    <span>·</span>
                    <span className="text-primary font-semibold">{selectedLevelLabel}</span>
                  </>
                )}
              </div>
              <div className="text-sm font-bold text-foreground truncate">{selectedLabel}</div>
            </div>
            {selectedId !== rootId && (
              <button
                type="button"
                onClick={() => setSelectedId(rootId)}
                className="flex-none rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                Tous les canaux
              </button>
            )}
          </div>

          {error ? null : loading && !status ? (
            <div className="flex items-center gap-2 py-10 text-xs text-muted-foreground">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Calcul des statuts…
            </div>
          ) : !status || status.total === 0 ? (
            <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
              Aucune transaction pour cette sélection.
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-3"
              >
                <div className="flex items-end justify-between rounded-xl border border-border bg-muted/20 px-3 py-2.5">
                  <div>
                    <div className="text-[10px] text-muted-foreground">Taux de réussite</div>
                    <div
                      className={cn("text-2xl font-black tabular-nums", explorer?.successRateClass)}
                    >
                      {fmtPct(successRate)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-muted-foreground">Total</div>
                    <div className="text-sm font-bold tabular-nums text-foreground">
                      {fmtN(status.total)} tx
                    </div>
                  </div>
                </div>

                <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                  {renderedStatusItems.map((s) => {
                    const pct = s.percentage;
                    if (pct <= 0) return null;
                    return (
                      <motion.div
                        key={s.key}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.5, ease: "easeOut" }}
                        style={{ background: s.color }}
                        title={`${s.label}: ${fmtPct(pct)}`}
                      />
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  {renderedStatusItems.map((s) => {
                    const Icon = s.Icon;
                    if (s.value <= 0) return null;
                    return (
                      <div key={s.key} className="flex items-center gap-2 text-xs">
                        <Icon className="w-3.5 h-3.5 flex-none" style={{ color: s.color }} />
                        <span className="flex-1 text-foreground">{s.label}</span>
                        <span className="tabular-nums text-muted-foreground">{fmtN(s.value)}</span>
                        <span className="tabular-nums font-medium w-12 text-right">
                          {fmtPct(s.percentage)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <div ref={containerRef} className="p-2 min-h-[320px] flex items-center justify-center">
          {error ? (
            <div role="alert" className="text-xs text-red-500 px-4 text-center">
              Impossible de charger les canaux. Erreur lors du chargement de la matrice canal.
            </div>
          ) : loading ? (
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          ) : hasDimensions ? (
            <ReactECharts
              ref={chartRef}
              echarts={echarts}
              option={option as EChartsOption}
              style={{ width: "100%", height: 320 }}
              onEvents={onEvents}
              notMerge
              lazyUpdate
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
