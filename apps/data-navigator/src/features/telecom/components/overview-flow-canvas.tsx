"use client";

import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
} from "@xyflow/react";
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Crosshair,
  Eye,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  Network,
  Pause,
  Play,
  Scale,
  Search,
  Waves,
  X,
  Zap,
} from "lucide-react";
import { useOverviewFlowCanvas } from "@/features/telecom/hooks/use-overview-flow-canvas";
import { fmtAverageTicket, fmtCurrencyDinars, fmtN, fmtPct } from "@/features/telecom/lib/format";
import {
  edgeTypes,
  nodeTypes,
  type ScorecardNodeData,
} from "@/features/telecom/lib/overview-flow-graph";
import {
  compareVolumeNarrative,
  flowMinimapNodeColor,
  getDepthSemanticLabel,
  getOverviewStatusPresentation,
  slaBenchmarkTextClass,
  slaComplianceLabel,
  slaSuccessRateBadgeClass,
} from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";
import { useAppTheme } from "@/hooks/use-app-theme";
import { cn } from "@/shared/utils";

const formatCurrencyDinars = fmtCurrencyDinars;
const formatAverageTicket = fmtAverageTicket;

export function OverviewFlowCanvas(props: {
  canals: Types.CanalSummary[];
  kpi: Types.KPISummary | null;
  hourly: Types.HourlyRow[];
  selectedCanalId: string | null;
  onSelectCanal: (id: string | null) => void;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const { resolvedTheme } = useAppTheme();
  const flowIsDark = resolvedTheme === "dark";
  const vm = useOverviewFlowCanvas(props);
  const {
    nodes,
    edges,
    lens,
    setLens,
    orientation,
    setOrientation,
    density,
    setDensity,
    comparingNodeId,
    setComparingNodeId,
    multiSelectedIds,
    setMultiSelectedIds,
    selectedHour,
    setSelectedHour,
    isPlayingScrubber,
    togglePlayScrubber,
    searchQuery,
    setSearchQuery,
    searchMatchIndex,
    isInspectorOpen,
    setIsInspectorOpen,
    copiedSummary,
    selectedItem,
    selectedStatusPresentation,
    comparingItem,
    breadcrumbs,
    matchingNodeIds,
    anomalousIds,
    bottlenecks,
    multiAggregatedMetrics,
    handleTriageBottlenecks,
    handleTriageAnomalies,
    handleCycleSearch,
    handleCopySummary,
    hourlyBars,
    fitView,
    handleClearIsolation,
    handleExpandAll,
    handleCollapseAll,
    isolatedBranchId,
    effectiveRoot,
    selectedCanalId,
    onSelectCanal,
    setSearchMatchIndex,
    handleFocusNode,
    handleStartCompare,
    handleIsolateBranch,
  } = vm;

  return (
    <div className="relative h-[760px] w-full rounded-2xl border border-border/80 bg-background overflow-hidden shadow-2xs">
      {/* Top Floating Control Panel */}
      <Panel position="top-left" className="m-3 space-y-2 pointer-events-auto">
        {/* Row 1: Main Control Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 bg-card/95 backdrop-blur-md p-1.5 rounded-2xl border border-border/80 shadow-md text-xs">
          {/* Header Title with live node count */}
          <div className="flex items-center gap-1.5 px-2 font-bold text-foreground">
            <Network className="size-3.5 text-primary" />
            <span className="hidden sm:inline">Flow Navigator</span>
            <span className="rounded-full bg-primary/10 text-primary px-1.5 py-0.2 text-[10px] font-semibold tabular-nums">
              {nodes.length} nœuds
            </span>
          </div>

          <div className="h-4 w-px bg-border/60 mx-0.5" />

          {/* Operational Lens Selector (Heatmap) */}
          <div className="flex items-center bg-muted/40 p-0.5 rounded-xl border border-border/40">
            <button
              type="button"
              onClick={() => setLens("sla")}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all",
                lens === "sla"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Lentille SLA : Colore les flux selon le contrat (95%)"
            >
              <Activity className="size-3 text-emerald-500" />
              <span>Santé SLA</span>
            </button>
            <button
              type="button"
              onClick={() => setLens("volume")}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all",
                lens === "volume"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Lentille Débit : Liens Sankey pondérés au volume"
            >
              <Waves className="size-3 text-cyan-500" />
              <span>Débit Sankey</span>
            </button>
            <button
              type="button"
              onClick={() => setLens("revenue")}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all",
                lens === "revenue"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Lentille Revenus : Artères monétaires en Dinars"
            >
              <Coins className="size-3 text-amber-500" />
              <span>Revenus</span>
            </button>
          </div>

          <div className="h-4 w-px bg-border/60 mx-0.5" />

          {/* Bottleneck Triage Trigger */}
          <button
            type="button"
            onClick={handleTriageBottlenecks}
            className="px-2 py-1 rounded-xl text-[11px] font-bold text-rose-500 bg-rose-500/10 hover:bg-rose-500/15 transition-colors flex items-center gap-1"
            title="Détecter les goulets d'étranglement réseau"
          >
            <AlertTriangle className="size-3" />
            <span>Goulots ({bottlenecks.length})</span>
          </button>

          {/* Anomaly Radar Trigger */}
          <button
            type="button"
            onClick={handleTriageAnomalies}
            className="px-2 py-1 rounded-xl text-[11px] font-bold text-amber-500 bg-amber-500/10 hover:bg-amber-500/15 transition-colors flex items-center gap-1"
            title="Radar d'anomalies statistiques"
          >
            <Zap className="size-3" />
            <span>Anomalies ({anomalousIds.size})</span>
          </button>

          {/* Orientation Switcher */}
          <button
            type="button"
            onClick={() => {
              setOrientation((prev) => (prev === "horizontal" ? "vertical" : "horizontal"));
              setTimeout(() => fitView({ padding: 0.18, duration: 400 }), 60);
            }}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors flex items-center gap-1"
            title="Basculer entre vue horizontale et verticale"
          >
            <ArrowRightLeft className="size-3" />
            <span>{orientation === "horizontal" ? "Horizontal" : "Vertical"}</span>
          </button>

          {/* Density Switcher */}
          <div className="flex items-center bg-muted/40 p-0.5 rounded-lg border border-border/40">
            <button
              type="button"
              onClick={() => {
                setDensity("detailed");
                setTimeout(() => fitView({ padding: 0.15, duration: 400 }), 50);
              }}
              className={cn(
                "px-2 py-0.5 rounded-md text-[10px] font-bold transition-all",
                density === "detailed"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Complet
            </button>
            <button
              type="button"
              onClick={() => {
                setDensity("compact");
                setTimeout(() => fitView({ padding: 0.2, duration: 400 }), 50);
              }}
              className={cn(
                "px-2 py-0.5 rounded-md text-[10px] font-bold transition-all",
                density === "compact"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Compact
            </button>
          </div>

          <div className="h-4 w-px bg-border/60 mx-0.5" />

          {/* View Expand & Recenter */}
          <button
            type="button"
            onClick={handleExpandAll}
            className="px-1.5 py-1 rounded-lg text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            title="Tout déplier"
          >
            Déplier
          </button>
          <button
            type="button"
            onClick={handleCollapseAll}
            className="px-1.5 py-1 rounded-lg text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            title="Tout replier"
          >
            Replier
          </button>
          <button
            type="button"
            onClick={() => fitView({ padding: 0.18, duration: 400 })}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            title="Recentrer la vue"
          >
            <Maximize2 className="size-3.5" />
          </button>
        </div>

        {/* Active Isolation Banner */}
        {isolatedBranchId && (
          <div className="flex items-center justify-between gap-2 bg-violet-500/10 border border-violet-500/30 backdrop-blur-md px-3 py-1.5 rounded-xl shadow-md text-xs text-violet-600 dark:text-violet-300">
            <div className="flex items-center gap-1.5 font-bold">
              <Minimize2 className="size-3.5" />
              <span>Branche Isolée : {effectiveRoot.name}</span>
            </div>
            <button
              type="button"
              onClick={handleClearIsolation}
              className="px-2 py-0.5 rounded-md bg-violet-500/20 hover:bg-violet-500/30 font-bold text-[10px] transition-colors"
            >
              Quitter l'isolation
            </button>
          </div>
        )}

        {/* Row 4: Breadcrumb Navigation Trail */}
        {breadcrumbs.length > 1 && !isolatedBranchId && (
          <div className="flex items-center gap-1 bg-card/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-border/80 shadow-md text-xs overflow-x-auto max-w-[85vw] sm:max-w-[680px]">
            <span className="text-[10px] font-bold text-muted-foreground mr-1 uppercase tracking-wider flex-none">
              Chemin :
            </span>
            {breadcrumbs.map((crumb, idx) => (
              <div key={crumb.id} className="flex items-center gap-1 flex-none">
                {idx > 0 && <ChevronRight className="size-3 text-muted-foreground/50" />}
                <button
                  type="button"
                  onClick={() => {
                    onSelectCanal(crumb.id === "root" ? null : crumb.id);
                    handleFocusNode(crumb.id, { forceRecenter: true });
                  }}
                  className={cn(
                    "text-[11px] font-semibold transition-colors hover:text-primary",
                    crumb.id === selectedCanalId
                      ? "text-primary font-bold underline underline-offset-2"
                      : "text-muted-foreground",
                  )}
                >
                  {crumb.name}
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => onSelectCanal(null)}
              className="ml-auto text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors"
              title="Désélectionner"
            >
              <X className="size-3" />
            </button>
          </div>
        )}
      </Panel>

      {/* Top Right: Spotlight Search & Match Cycling */}
      <Panel position="top-right" className="m-3 pointer-events-auto">
        <div className="flex items-center gap-1.5 bg-card/95 backdrop-blur-md p-1 rounded-2xl border border-border/80 shadow-md">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
            <input
              type="text"
              placeholder="Localiser un flux…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchMatchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCycleSearch("next");
              }}
              className="h-8 w-36 sm:w-44 rounded-xl bg-transparent pl-7 pr-6 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          {matchingNodeIds.length > 0 && (
            <div className="flex items-center gap-1 pr-1 border-l border-border/50 pl-1 text-[10px] text-muted-foreground font-semibold">
              <span className="tabular-nums">
                {searchMatchIndex + 1}/{matchingNodeIds.length}
              </span>
              <button
                type="button"
                onClick={() => handleCycleSearch("prev")}
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <ChevronUp className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => handleCycleSearch("next")}
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <ChevronDown className="size-3" />
              </button>
            </div>
          )}
        </div>
      </Panel>

      {/* Multi-Selection Basket Aggregate Floating Drawer (if Shift-selected) */}
      {multiAggregatedMetrics && (
        <Panel position="bottom-center" className="m-3 pointer-events-auto">
          <div className="flex items-center gap-4 bg-card/95 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-indigo-500/40 shadow-2xl text-xs">
            <div className="flex items-center gap-2">
              <CheckSquare className="size-4 text-indigo-500" />
              <span className="font-extrabold text-foreground">
                Agrégat Sélectionné ({multiAggregatedMetrics.count} flux)
              </span>
            </div>

            <div className="h-4 w-px bg-border/60" />

            <div className="space-y-0.5 text-right">
              <span className="text-[10px] text-muted-foreground">Volume Cumulé</span>
              <div className="font-extrabold text-foreground tabular-nums">
                {fmtN(multiAggregatedMetrics.totalVol)}
              </div>
            </div>

            <div className="space-y-0.5 text-right">
              <span className="text-[10px] text-muted-foreground">Taux Moyen</span>
              <div
                className={cn(
                  "font-extrabold tabular-nums",
                  slaBenchmarkTextClass(multiAggregatedMetrics.rate),
                )}
              >
                {fmtPct(multiAggregatedMetrics.rate)}
              </div>
            </div>

            <div className="space-y-0.5 text-right">
              <span className="text-[10px] text-muted-foreground">CA Total</span>
              <div className="font-extrabold text-foreground tabular-nums">
                {formatCurrencyDinars(multiAggregatedMetrics.totalAmount).compact}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMultiSelectedIds(new Set())}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 ml-2"
              title="Vider la sélection"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </Panel>
      )}

      {/* React Flow Canvas Engine */}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        colorMode={flowIsDark ? "dark" : "light"}
        fitView
        fitViewOptions={{ padding: 0.22, maxZoom: 0.95, duration: 500 }}
        autoPanOnNodeFocus={true}
        minZoom={0.2}
        maxZoom={1.6}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1}
          color={flowIsDark ? "rgba(148, 163, 184, 0.18)" : "rgba(100, 116, 139, 0.28)"}
        />
        <Controls
          showInteractive={false}
          position="bottom-left"
          className="!bg-card/95 !border !border-border/80 !shadow-lg !rounded-xl overflow-hidden [&>button]:!bg-card [&>button]:!border-border/60 [&>button]:!fill-foreground [&>button]:hover:!bg-muted"
        />
        <MiniMap
          position="bottom-right"
          bgColor={flowIsDark ? "oklch(0.22 0.02 250)" : "oklch(0.97 0.01 250)"}
          maskColor={flowIsDark ? "rgba(10, 21, 24, 0.55)" : "rgba(248, 250, 252, 0.72)"}
          maskStrokeColor={
            flowIsDark ? "oklch(0.675 0.16 266 / 50%)" : "oklch(0.55 0.12 266 / 45%)"
          }
          nodeColor={(n) => {
            const item = (n.data as unknown as ScorecardNodeData)?.item;
            return flowMinimapNodeColor(item);
          }}
          nodeStrokeColor={flowIsDark ? "rgba(255, 255, 255, 0.45)" : "rgba(15, 23, 42, 0.35)"}
          nodeStrokeWidth={1.5}
          nodeBorderRadius={4}
          className="!rounded-2xl !border !border-border/80 !shadow-xl overflow-hidden !bg-card"
        />
      </ReactFlow>

      {/* A / B Benchmark Comparison Drawer (if in compare mode) */}
      {comparingItem && selectedItem && comparingItem.id !== selectedItem.id && isInspectorOpen && (
        <div className="absolute right-4 bottom-4 z-20 w-88 sm:w-96 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-4 shadow-2xl space-y-3.5 transition-all animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-center justify-between pb-2 border-b border-border/60">
            <div className="flex items-center gap-2">
              <Scale className="size-4 text-amber-500" />
              <h4 className="text-xs font-black text-foreground">Comparatif A / B</h4>
            </div>
            <button
              type="button"
              onClick={() => setComparingNodeId(null)}
              className="text-muted-foreground hover:text-foreground p-1 rounded-md"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Compared Targets Badges */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 space-y-0.5">
              <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400">FLUX A</span>
              <div className="font-extrabold text-foreground truncate">{comparingItem.name}</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-0.5">
              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                FLUX B
              </span>
              <div className="font-extrabold text-foreground truncate">{selectedItem.name}</div>
            </div>
          </div>

          {/* Variance Rows */}
          <div className="space-y-2 text-xs divide-y divide-border/40 pt-1">
            <div className="flex items-center justify-between pt-1 text-[11px]">
              <span className="text-muted-foreground">Volume de Transactions</span>
              <div className="text-right">
                <span className="font-bold text-foreground">{fmtN(comparingItem.total)}</span>
                <span className="text-muted-foreground mx-1.5">vs</span>
                <span className="font-bold text-foreground">{fmtN(selectedItem.total)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1.5 text-[11px]">
              <span className="text-muted-foreground">Taux de Succès SLA</span>
              <div className="text-right font-bold">
                <span className={slaBenchmarkTextClass(comparingItem.successRate)}>
                  {fmtPct(comparingItem.successRate)}
                </span>
                <span className="text-muted-foreground mx-1.5">vs</span>
                <span className={slaBenchmarkTextClass(selectedItem.successRate)}>
                  {fmtPct(selectedItem.successRate)}
                </span>
                <span className="ml-1.5 text-[10px] text-muted-foreground">
                  (Δ {(selectedItem.successRate - comparingItem.successRate).toFixed(1)} pt)
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1.5 text-[11px]">
              <span className="text-muted-foreground">Chiffre d'Affaires</span>
              <div className="text-right font-bold">
                <span>{formatCurrencyDinars(comparingItem.amount).compact}</span>
                <span className="text-muted-foreground mx-1.5">vs</span>
                <span>{formatCurrencyDinars(selectedItem.amount).compact}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1.5 text-[11px]">
              <span className="text-muted-foreground">Panier Moyen</span>
              <div className="text-right font-semibold">
                <span>{formatAverageTicket(comparingItem.avgAmount)}</span>
                <span className="text-muted-foreground mx-1.5">vs</span>
                <span>{formatAverageTicket(selectedItem.avgAmount)}</span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-muted/40 border border-border/50 text-[10px] text-muted-foreground leading-relaxed">
            {compareVolumeNarrative(comparingItem, selectedItem)}
          </div>

          <button
            type="button"
            onClick={() => setComparingNodeId(null)}
            className="w-full h-7 rounded-lg bg-muted text-foreground font-bold text-xs hover:bg-muted/80 transition-colors"
          >
            Fermer le mode comparatif
          </button>
        </div>
      )}

      {/* Selected Node Floating Operational Inspector Drawer (Standard Mode) */}
      {selectedItem &&
        (!comparingItem || comparingItem.id === selectedItem.id) &&
        isInspectorOpen && (
          <div className="absolute right-4 bottom-4 z-20 w-84 sm:w-92 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-4 shadow-2xl space-y-3.5 transition-all animate-in fade-in slide-in-from-bottom-2">
            {/* Header with Color Badge, Depth Label & Dismiss */}
            <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="size-3.5 rounded-md flex-none shadow-2xs"
                  style={{ background: selectedItem.color ?? "#94a3b8" }}
                />
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-foreground truncate leading-tight">
                    {selectedItem.name}
                  </h4>
                  <div className="text-[10px] text-muted-foreground font-medium">
                    {getDepthSemanticLabel(selectedItem.depth)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                  title="Copier l'audit dans le presse-papiers"
                >
                  {copiedSummary ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectCanal(null)}
                  className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted/60 transition-colors"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {/* SLA Performance Target & Gap Indicator */}
            <div className="rounded-xl border border-border/60 bg-muted/20 p-2.5 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  Taux de Succès & SLA
                </span>
                <span
                  className={cn(
                    "font-black tabular-nums text-xs px-1.5 py-0.2 rounded-md",
                    slaSuccessRateBadgeClass(selectedItem.successRate),
                  )}
                >
                  {fmtPct(selectedItem.successRate)}
                </span>
              </div>
              <div className="text-[10px] text-muted-foreground flex items-center justify-between">
                <span>Cible contractuelle : 95.0%</span>
                <span
                  className={cn(
                    "font-medium",
                    slaComplianceLabel(selectedItem.successRate).className,
                  )}
                >
                  {slaComplianceLabel(selectedItem.successRate).text}
                </span>
              </div>
            </div>

            {/* Financial Loss Estimator Card (if declines exist) */}
            {selectedItem.declined > 0 && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    Manque à Gagner Estimé (Rejets)
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {fmtN(selectedItem.declined)} échecs ×{" "}
                    {formatAverageTicket(selectedItem.avgAmount)}
                  </div>
                </div>
                <div className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatCurrencyDinars(selectedItem.declined * selectedItem.avgAmount).compact}
                </div>
              </div>
            )}

            {/* Primary Financial & Volume Metrics Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-muted/30 p-2.5 space-y-0.5">
                <span className="text-[10px] text-muted-foreground">Volume Traité</span>
                <div className="text-sm font-extrabold text-foreground tabular-nums">
                  {fmtN(selectedItem.total)}
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {fmtPct(selectedItem.share)} du global
                </span>
              </div>

              <div className="rounded-xl bg-muted/30 p-2.5 space-y-0.5">
                <span className="text-[10px] text-muted-foreground">Chiffre d'Affaires</span>
                <div className="text-sm font-extrabold text-foreground tabular-nums">
                  {formatCurrencyDinars(selectedItem.amount).compact}
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Ticket : {formatAverageTicket(selectedItem.avgAmount)}
                </span>
              </div>
            </div>

            {/* Status Breakdown Progress Bar & Detail Rows */}
            <div className="space-y-1.5 pt-0.5">
              <div className="h-2 w-full rounded-full bg-muted/50 overflow-hidden flex">
                {selectedItem.total > 0 &&
                  selectedStatusPresentation?.bars.map((row) => (
                    <div
                      key={row.key}
                      className={`${row.barClassName} h-full`}
                      style={{ width: `${row.percentage}%` }}
                      title={`${row.label}: ${fmtN(row.count)} (${fmtPct(row.percentage)})`}
                    />
                  ))}
              </div>

              <div
                className={cn(
                  "grid gap-1 text-[10px] tabular-nums pt-1 text-center",
                  selectedStatusPresentation?.cardGridClassName,
                )}
              >
                {selectedStatusPresentation?.cards.map((row) => (
                  <div key={row.key} className={cn("rounded p-1 font-bold", row.cardClassName)}>
                    <div>{fmtN(row.count)}</div>
                    <div className="text-[9px] font-normal">{row.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mini 24h Hourly Profile Sparkline */}
            {hourlyBars.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-border/50">
                <div className="flex items-center justify-between text-[10px] text-muted-foreground font-semibold">
                  <span>Profil Horaire Système (0h – 23h)</span>
                  <span className="tabular-nums">24h</span>
                </div>
                <div className="h-8 flex items-end gap-0.5 pt-1">
                  {hourlyBars.map((b) => (
                    <div
                      key={b.hour}
                      className={cn(
                        "flex-1 transition-colors rounded-xs group/bar relative",
                        selectedHour === b.hour ? "bg-primary" : "bg-primary/40 hover:bg-primary",
                      )}
                      style={{ height: `${Math.max(b.pct, 8)}%` }}
                      title={`${b.hour}h : ${fmtN(b.total)} txns`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Quick Actions Footer */}
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => handleStartCompare(selectedItem.id)}
                className="flex-1 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-xs flex items-center justify-center gap-1 hover:bg-amber-500/20 transition-colors"
              >
                <Scale className="size-3" />
                <span>Comparer</span>
              </button>

              {selectedItem.children && selectedItem.children.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleIsolateBranch(selectedItem.id)}
                  className="flex-1 h-7 rounded-lg bg-violet-500/10 text-violet-500 font-bold text-xs flex items-center justify-center gap-1 hover:bg-violet-500/20 transition-colors"
                >
                  <Minimize2 className="size-3" />
                  <span>Isoler</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleFocusNode(selectedItem.id, { forceRecenter: true })}
                className="h-7 px-2.5 rounded-lg bg-muted text-foreground font-bold text-xs flex items-center justify-center gap-1 hover:bg-muted/80 transition-colors"
                title="Centrer la caméra"
              >
                <Crosshair className="size-3 text-primary" />
              </button>
            </div>
          </div>
        )}
    </div>
  );
}
