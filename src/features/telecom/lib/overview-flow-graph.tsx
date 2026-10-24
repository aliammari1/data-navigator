"use client";

import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getSmoothStepPath,
  Handle,
  MarkerType,
  type Node,
  type NodeProps,
  NodeToolbar,
  Position,
} from "@xyflow/react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Crosshair,
  Eye,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  Scale,
  Search,
  Zap,
} from "lucide-react";
import { memo } from "react";
import { fmtAverageTicket, fmtCurrencyDinars, fmtN, fmtPct } from "@/features/telecom/lib/format";
import {
  type CanalHierarchyItem,
  compareVolumeNarrative,
  findOverviewHierarchyItem,
  flowSlaStrokeColor,
  getDepthSemanticLabel,
  getFlowNodeHealth,
  getOverviewStatusPresentation,
  getOverviewSubtreeIds,
  slaBenchmarkTextClass,
  slaComplianceLabel,
  slaSuccessRateBadgeClass,
} from "@/features/telecom/lib/telecom-presentation";
import { cn } from "@/shared/utils";

const formatCurrencyDinars = fmtCurrencyDinars;
const formatAverageTicket = fmtAverageTicket;

// ─── Operational Lenses & Orientations ────────────────────────────────────────

export type FlowLens = "sla" | "volume" | "revenue";
export type FlowOrientation = "horizontal" | "vertical";

// ─── Dimensions Constants ─────────────────────────────────────────────────────

const DETAILED_WIDTH = 270;
const DETAILED_HEIGHT = 136;
const DETAILED_H_SPACING = 90;
const DETAILED_V_SPACING = 24;

const COMPACT_WIDTH = 220;
const COMPACT_HEIGHT = 52;
const COMPACT_H_SPACING = 65;
const COMPACT_V_SPACING = 14;

// ─── Custom Edge Component with Dynamic Sankey Flow & Particles ───────────────

interface ScorecardEdgeData extends Record<string, unknown> {
  color?: string;
  isWarning?: boolean;
  isSelectedPath?: boolean;
  isDimmed?: boolean;
  shareText?: string;
  volumeText?: string;
  strokeWidth: number;
  particleSpeed: number;
  particleCount: number;
  targetId?: string;
  onSelect?: (id: string) => void;
  orientation: FlowOrientation;
}

function ScorecardFlowEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}: EdgeProps<Edge<ScorecardEdgeData, "scorecardEdge">>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 18,
  });

  const color = data?.color ?? "#94a3b8";
  const isWarning = Boolean(data?.isWarning);
  const isSelectedPath = Boolean(data?.isSelectedPath);
  const isDimmed = Boolean(data?.isDimmed);
  const strokeWidth = data?.strokeWidth ?? 2;
  const particleSpeed = data?.particleSpeed ?? 4;
  const particleCount = data?.particleCount ?? 1;

  const isVertical = data?.orientation === "vertical";
  // Anchor the badge firmly to the branch segment entering the target node,
  // preventing it from drifting onto the common vertical spine next to unrelated siblings.
  const badgeX = isVertical ? targetX : (sourceX + targetX * 3) / 4;
  const badgeY = isVertical ? (sourceY + targetY * 3) / 4 : targetY;

  return (
    <>
      {/* Background ambient glow when path is selected */}
      {isSelectedPath && (
        <path
          d={edgePath}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth + 5}
          className="opacity-35 blur-xs transition-all duration-300 pointer-events-none"
        />
      )}

      {/* Main SVG connecting line with Sankey proportional width */}
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: isWarning ? "#f43f5e" : color,
          strokeWidth,
          strokeDasharray: isWarning ? "6 4" : undefined,
          opacity: isDimmed ? 0.18 : 0.85,
          transition: "stroke-width 0.25s, opacity 0.25s, stroke 0.25s",
        }}
      />

      {/* Dynamic Animated Particles proportional to throughput */}
      {!isDimmed && (
        <>
          <circle
            r={isSelectedPath ? 3.5 : 2.5}
            fill={isWarning ? "#f43f5e" : color}
            className="pointer-events-none"
          >
            <animateMotion dur={`${particleSpeed}s`} repeatCount="indefinite" path={edgePath} />
          </circle>
          {particleCount > 1 && (
            <circle r={2.2} fill={isWarning ? "#f43f5e" : color} className="pointer-events-none">
              <animateMotion
                dur={`${particleSpeed}s`}
                begin={`-${particleSpeed / 2}s`}
                repeatCount="indefinite"
                path={edgePath}
              />
            </circle>
          )}
        </>
      )}

      {/* Flow Micro Metric Badge in Center */}
      {data?.shareText && !isDimmed && (
        <EdgeLabelRenderer>
          <button
            type="button"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${badgeX}px,${badgeY}px)`,
              pointerEvents: "all",
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (data?.targetId && data.onSelect) {
                data.onSelect(data.targetId);
              }
            }}
            className={cn(
              "nodrag nopan rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums border shadow-2xs transition-all cursor-pointer select-none",
              isSelectedPath
                ? "bg-card text-foreground border-primary/50 ring-1 ring-primary/40 shadow-xs scale-105"
                : "bg-background/90 text-muted-foreground border-border/80 hover:bg-card hover:text-foreground",
            )}
            title={`Flux: ${data.shareText}${data.volumeText ? ` (${data.volumeText})` : ""}`}
          >
            {data.shareText}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const edgeTypes = {
  scorecardEdge: memo(ScorecardFlowEdgeComponent),
};

// ─── Custom React Flow Scorecard Node Component ───────────────────────────────

export interface ScorecardNodeData extends Record<string, unknown> {
  item: CanalHierarchyItem;
  density: "detailed" | "compact";
  lens: FlowLens;
  orientation: FlowOrientation;
  isExpanded: boolean;
  hasChildren: boolean;
  isSelected: boolean;
  isMultiSelected: boolean;
  isComparingTarget: boolean;
  isInActivePath: boolean;
  isDimmed: boolean;
  matchesSearch: boolean;
  isAnomaly: boolean;
  simulatedSla?: number;
  isRoot?: boolean;
  depthLabel: string;
  onToggle: (id: string) => void;
  onSelect: (id: string, isShift: boolean) => void;
  onFocusNode: (id: string) => void;
  onInspect: (id: string) => void;
  onStartCompare: (id: string) => void;
  onIsolateBranch: (id: string) => void;
}

function ScorecardFlowNodeComponent({ data }: NodeProps<Node<ScorecardNodeData, "scorecardNode">>) {
  const {
    item,
    density,
    lens,
    orientation,
    isExpanded,
    hasChildren,
    isSelected,
    isMultiSelected,
    isComparingTarget,
    isInActivePath,
    isDimmed,
    matchesSearch,
    isAnomaly,
    simulatedSla,
    isRoot,
    onToggle,
    onSelect,
    onFocusNode,
    onInspect,
    onStartCompare,
    onIsolateBranch,
  } = data;
  const statusPresentation = getOverviewStatusPresentation(item);

  const Icon = item.icon ?? Activity;
  const { currentSla, isSlaMet, isSlaWarning, isBottleneck, accentColor } = getFlowNodeHealth(
    item,
    simulatedSla,
    lens,
  );

  const targetHandlePos = orientation === "vertical" ? Position.Top : Position.Left;
  const sourceHandlePos = orientation === "vertical" ? Position.Bottom : Position.Right;

  // COMPACT MODE CARD
  if (density === "compact") {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          if (hasChildren && !e.shiftKey) onToggle(item.id);
          onSelect(item.id, e.shiftKey);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (hasChildren) onToggle(item.id);
            onSelect(item.id, false);
          }
        }}
        className={cn(
          "group relative w-[220px] select-none rounded-xl border transition-all duration-200 cursor-pointer text-left bg-card/95 backdrop-blur-xs overflow-hidden",
          isSelected
            ? "border-primary ring-2 ring-primary/50 shadow-lg scale-[1.02]"
            : isMultiSelected
              ? "border-indigo-500 ring-2 ring-indigo-500/50 shadow-md bg-indigo-500/5"
              : isComparingTarget
                ? "border-amber-500 ring-2 ring-amber-500/50 shadow-lg"
                : isInActivePath
                  ? "border-primary/60 ring-1 ring-primary/30 shadow-md"
                  : isDimmed
                    ? "border-border/40 opacity-35 hover:opacity-100"
                    : "border-border/80 hover:border-primary/40 hover:shadow-md",
          matchesSearch && "ring-2 ring-amber-500 shadow-md",
          isAnomaly && "ring-2 ring-amber-500/80 shadow-amber-500/20 shadow-md",
          isBottleneck && "border-rose-500/80 shadow-rose-500/15 shadow-md ring-1 ring-rose-500/40",
          isRoot && "border-primary/50 bg-primary/5",
        )}
      >
        {/* In-Node Action Toolbar */}
        {isSelected && (
          <NodeToolbar
            position={orientation === "vertical" ? Position.Right : Position.Top}
            offset={6}
            isVisible={isSelected}
            className="flex items-center gap-1 rounded-xl bg-card/95 backdrop-blur-md px-1.5 py-1 border border-border shadow-lg text-xs pointer-events-auto z-50"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFocusNode(item.id);
              }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-foreground transition-colors"
              title="Centrer la caméra sur ce flux"
            >
              <Crosshair className="size-3 text-primary" />
              <span>Centrer</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartCompare(item.id);
              }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-amber-500 transition-colors"
              title="Comparer avec un autre flux"
            >
              <Scale className="size-3" />
              <span>Comparer</span>
            </button>
            {hasChildren && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onIsolateBranch(item.id);
                }}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-foreground transition-colors"
                title="Isoler cette branche"
              >
                <Minimize2 className="size-3 text-violet-500" />
                <span>Isoler</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect(item.id);
              }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-foreground transition-colors"
            >
              <Eye className="size-3 text-muted-foreground" />
              <span>Détails</span>
            </button>
          </NodeToolbar>
        )}

        {!isRoot && (
          <Handle
            type="target"
            position={targetHandlePos}
            className="!size-2 !border-2 !border-background !bg-border group-hover:!bg-primary transition-colors"
          />
        )}

        <div className="flex items-center h-full p-2.5 gap-2">
          <div
            className="w-1.5 self-stretch rounded-full flex-none"
            style={{ background: accentColor }}
          />

          <div className="size-6 rounded-lg grid place-items-center flex-none border border-border/60 bg-background shadow-2xs">
            <Icon className="size-3" style={{ color: accentColor }} />
          </div>

          <div className="min-w-0 flex-1">
            <div
              className={cn(
                "truncate text-xs font-bold text-foreground leading-tight flex items-center gap-1",
                isRoot && "text-primary font-black",
              )}
              title={item.name}
            >
              <span className="truncate">{item.name}</span>
              {simulatedSla !== undefined && (
                <span className="rounded-xs bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[8px] font-black px-1 flex-none">
                  SIM
                </span>
              )}
            </div>
            <div className="text-[10px] text-muted-foreground tabular-nums">
              {lens === "revenue" ? formatCurrencyDinars(item.amount).compact : fmtN(item.total)}
            </div>
          </div>

          <span
            className={cn(
              "rounded-full px-1.5 py-0.2 text-[9px] font-semibold tabular-nums flex-none border",
              isSlaMet
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                : isSlaWarning
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                  : "bg-rose-500/10 text-rose-500 border-rose-500/20",
            )}
          >
            {fmtPct(currentSla)}
          </span>

          {hasChildren && (
            <ChevronRight
              className={cn(
                "size-3 text-muted-foreground transition-transform flex-none",
                isExpanded && (orientation === "vertical" ? "rotate-90" : "rotate-90 text-primary"),
              )}
            />
          )}
        </div>

        {hasChildren && (
          <Handle
            type="source"
            position={sourceHandlePos}
            className="!size-2 !border-2 !border-background !bg-border group-hover:!bg-primary transition-colors"
          />
        )}
      </div>
    );
  }

  // DETAILED EXECUTIVE MODE CARD
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        if (hasChildren && !e.shiftKey) onToggle(item.id);
        onSelect(item.id, e.shiftKey);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (hasChildren) onToggle(item.id);
          onSelect(item.id, false);
        }
      }}
      className={cn(
        "group relative w-[270px] select-none rounded-2xl border transition-all duration-200 cursor-pointer text-left bg-card/95 backdrop-blur-xs",
        isSelected
          ? "border-primary ring-2 ring-primary/50 shadow-xl scale-[1.01]"
          : isMultiSelected
            ? "border-indigo-500 ring-2 ring-indigo-500/50 shadow-lg bg-indigo-500/5"
            : isComparingTarget
              ? "border-amber-500 ring-2 ring-amber-500/50 shadow-lg"
              : isInActivePath
                ? "border-primary/60 ring-1 ring-primary/30 shadow-md"
                : isDimmed
                  ? "border-border/40 opacity-35 hover:opacity-100"
                  : "border-border/80 hover:border-primary/40 hover:shadow-md",
        matchesSearch && "ring-2 ring-amber-500 shadow-md",
        isAnomaly && "ring-2 ring-amber-500/80 shadow-amber-500/20 shadow-md",
        isBottleneck && "border-rose-500/80 shadow-rose-500/15 shadow-md ring-1 ring-rose-500/40",
        isRoot && "border-primary/50 bg-primary/5",
      )}
      style={{
        boxShadow: isSelected
          ? "0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.12)"
          : undefined,
      }}
    >
      {/* In-Node Action Toolbar */}
      {isSelected && (
        <NodeToolbar
          position={orientation === "vertical" ? Position.Right : Position.Top}
          offset={8}
          isVisible={isSelected}
          className="flex items-center gap-1 rounded-xl bg-card/95 backdrop-blur-md px-1.5 py-1 border border-border shadow-lg text-xs pointer-events-auto z-50"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFocusNode(item.id);
            }}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-foreground transition-colors"
            title="Centrer la caméra sur ce flux"
          >
            <Crosshair className="size-3 text-primary" />
            <span>Centrer</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartCompare(item.id);
            }}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-amber-500 transition-colors"
            title="Comparer avec un autre flux"
          >
            <Scale className="size-3" />
            <span>Comparer</span>
          </button>
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIsolateBranch(item.id);
              }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-violet-500 transition-colors"
              title="Isoler cette branche"
            >
              <Minimize2 className="size-3" />
              <span>Isoler</span>
            </button>
          )}
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggle(item.id);
              }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-foreground transition-colors"
            >
              <GitBranch className="size-3 text-muted-foreground" />
              <span>{isExpanded ? "Replier" : "Déplier"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect(item.id);
            }}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-muted font-bold text-[10px] text-foreground transition-colors"
          >
            <Eye className="size-3 text-muted-foreground" />
            <span>Détails</span>
          </button>
        </NodeToolbar>
      )}

      {/* Incoming Connection Handle */}
      {!isRoot && (
        <Handle
          type="target"
          position={targetHandlePos}
          className="!size-2 !border-2 !border-background !bg-border group-hover:!bg-primary transition-colors"
        />
      )}

      {/* Category Color Strip Accent */}
      <div
        className="h-1.5 w-full rounded-t-2xl transition-all"
        style={{ background: accentColor }}
      />

      <div className="p-3 space-y-2">
        {/* Header: Icon, Name & SLA Status Badge */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={cn(
                "size-6 rounded-lg grid place-items-center flex-none border border-border/60 bg-background shadow-2xs",
              )}
            >
              <Icon className="size-3.5" style={{ color: accentColor }} />
            </div>
            <div className="min-w-0">
              <span
                className={cn(
                  "truncate text-xs font-bold text-foreground leading-tight block",
                  isRoot && "text-primary font-black",
                )}
                title={item.name}
              >
                {item.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-none">
            {simulatedSla !== undefined && (
              <span className="rounded-xs bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[8px] font-black px-1">
                SIM
              </span>
            )}
            <span
              className={cn(
                "rounded-full px-1.5 py-0.2 text-[9px] font-semibold tabular-nums tracking-wide border",
                isSlaMet
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : isSlaWarning
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                    : "bg-rose-500/10 text-rose-500 border-rose-500/20",
              )}
            >
              {fmtPct(currentSla)}
            </span>
          </div>
        </div>

        {/* Primary Metrics Row: Volume & Chiffre d'Affaires */}
        <div className="flex items-baseline justify-between text-xs pt-0.5">
          <div>
            <div className="font-extrabold text-foreground tabular-nums leading-none">
              {fmtN(item.total)}
            </div>
            <div className="text-[10px] text-muted-foreground font-medium pt-0.5 tabular-nums">
              {fmtPct(item.share)} du trafic
            </div>
          </div>

          <div className="text-right">
            <div className="font-bold text-foreground tabular-nums leading-none">
              {formatCurrencyDinars(item.amount).compact}
            </div>
            <div className="text-[10px] text-muted-foreground font-medium pt-0.5 tabular-nums">
              {formatAverageTicket(item.avgAmount)}
            </div>
          </div>
        </div>

        {/* Micro Status Distribution Bar */}
        <div className="h-1.5 w-full rounded-full bg-muted/50 overflow-hidden flex">
          {item.total > 0 ? (
            statusPresentation.bars.map((row) => (
              <div
                key={row.key}
                className={`${row.barClassName} h-full`}
                style={{ width: `${row.percentage}%` }}
                title={`${row.label}: ${fmtN(row.count)} (${fmtPct(row.percentage)})`}
              />
            ))
          ) : (
            <div className="bg-muted h-full w-full" />
          )}
        </div>

        {/* Expand / Collapse Trigger Indicator */}
        {hasChildren && (
          <div className="pt-1 border-t border-border/40 flex items-center justify-between text-[10px]">
            <span className="text-muted-foreground font-medium">
              {item.children?.length} sous-flux
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-bold transition-colors",
                isExpanded ? "text-primary" : "text-muted-foreground group-hover:text-primary",
              )}
            >
              {isExpanded ? (
                <>
                  <span>Réduire</span>
                  <ChevronDown className="size-3" />
                </>
              ) : (
                <>
                  <span>Déplier</span>
                  <ChevronRight className="size-3" />
                </>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Outgoing Connection Handle */}
      {hasChildren && (
        <Handle
          type="source"
          position={sourceHandlePos}
          className="!size-2 !border-2 !border-background !bg-border group-hover:!bg-primary transition-colors"
        />
      )}
    </div>
  );
}

export const nodeTypes = {
  scorecardNode: memo(ScorecardFlowNodeComponent),
};

// ─── Tidy Tree Layout Algorithm (Supporting Horizontal & Vertical) ────────────

export function computeTreeLayout(
  root: CanalHierarchyItem,
  expandedIds: Set<string>,
  selectedId: string | null,
  comparingId: string | null,
  multiSelectedIds: Set<string>,
  activeNodeIds: Set<string>,
  density: "detailed" | "compact",
  lens: FlowLens,
  orientation: FlowOrientation,
  searchQuery: string,
  anomalousIds: Set<string>,
  simulatedSlaMap: Map<string, number>,
  onToggle: (id: string) => void,
  onSelect: (id: string, isShift: boolean) => void,
  onFocusNode: (id: string) => void,
  onInspect: (id: string) => void,
  onStartCompare: (id: string) => void,
  onIsolateBranch: (id: string) => void,
): { nodes: Node<ScorecardNodeData>[]; edges: Edge<ScorecardEdgeData>[] } {
  const resultNodes: Node<ScorecardNodeData>[] = [];
  const resultEdges: Edge<ScorecardEdgeData>[] = [];
  const query = searchQuery.toLowerCase().trim();

  const nodeWidth = density === "compact" ? COMPACT_WIDTH : DETAILED_WIDTH;
  const nodeHeight = density === "compact" ? COMPACT_HEIGHT : DETAILED_HEIGHT;
  const hSpacing = density === "compact" ? COMPACT_H_SPACING : DETAILED_H_SPACING;
  const vSpacing = density === "compact" ? COMPACT_V_SPACING : DETAILED_V_SPACING;

  function getSubtreeSpan(item: CanalHierarchyItem): number {
    const isExpanded = expandedIds.has(item.id);
    const hasChildren = Boolean(item.children && item.children.length > 0);

    const baseSpan = orientation === "horizontal" ? nodeHeight + vSpacing : nodeWidth + hSpacing;

    if (!isExpanded || !hasChildren || !item.children) {
      return baseSpan;
    }

    const childrenSpan = item.children.reduce((sum, child) => sum + getSubtreeSpan(child), 0);
    return Math.max(baseSpan, childrenSpan);
  }

  function placeNode(
    item: CanalHierarchyItem,
    depth: number,
    startOffset: number,
    parentId?: string,
  ): { centerOffset: number } {
    const isExpanded = expandedIds.has(item.id);
    const hasChildren = Boolean(item.children && item.children.length > 0);

    let centerOffset: number;

    if (isExpanded && hasChildren && item.children) {
      let currentChildOffset = startOffset;
      const childCenters: number[] = [];

      for (const child of item.children) {
        const childSpan = getSubtreeSpan(child);
        const { centerOffset: childC } = placeNode(child, depth + 1, currentChildOffset, item.id);
        childCenters.push(childC);
        currentChildOffset += childSpan;
      }

      centerOffset = (childCenters[0] + childCenters[childCenters.length - 1]) / 2;
    } else {
      centerOffset = startOffset + (orientation === "horizontal" ? nodeHeight : nodeWidth) / 2;
    }

    const posX =
      orientation === "horizontal" ? depth * (nodeWidth + hSpacing) : centerOffset - nodeWidth / 2;

    const posY =
      orientation === "horizontal" ? centerOffset - nodeHeight / 2 : depth * (nodeHeight + 80);

    const isSelected = selectedId === item.id;
    const isMultiSelected = multiSelectedIds.has(item.id);
    const isComparingTarget = comparingId === item.id;
    const isInActivePath = activeNodeIds.has(item.id);
    const isDimmed =
      activeNodeIds.size > 0 && !isInActivePath && !isComparingTarget && !isMultiSelected;
    const matchesSearch = query.length > 0 && item.name.toLowerCase().includes(query);
    const isAnomaly = anomalousIds.has(item.id);
    const simulatedSla = simulatedSlaMap.get(item.id);

    resultNodes.push({
      id: item.id,
      type: "scorecardNode",
      position: { x: posX, y: posY },
      width: nodeWidth,
      height: nodeHeight,
      initialWidth: nodeWidth,
      initialHeight: nodeHeight,
      data: {
        item,
        density,
        lens,
        orientation,
        isExpanded,
        hasChildren,
        isSelected,
        isMultiSelected,
        isComparingTarget,
        isInActivePath,
        isDimmed,
        matchesSearch,
        isAnomaly,
        simulatedSla,
        isRoot: item.id === root.id,
        depthLabel: getDepthSemanticLabel(depth),
        onToggle,
        onSelect,
        onFocusNode,
        onInspect,
        onStartCompare,
        onIsolateBranch,
      },
    });

    if (parentId) {
      const effectiveRate = simulatedSlaMap.get(item.id) ?? item.successRate;
      const isCritical = effectiveRate < 88.0;
      const isWarning = lens === "sla" && isCritical;
      const isSelectedPath = activeNodeIds.has(parentId) && activeNodeIds.has(item.id);
      const isEdgeDimmed = activeNodeIds.size > 0 && !isSelectedPath;

      // Dynamic edge color derived from active lens & status
      let edgeColor = item.color ?? "#94a3b8";
      if (lens === "sla") {
        edgeColor = flowSlaStrokeColor(effectiveRate);
      } else if (lens === "volume") {
        edgeColor = item.share > 25 ? "#06b6d4" : item.share > 10 ? "#3b82f6" : "#818cf8";
      } else if (lens === "revenue") {
        edgeColor =
          item.amount > 1_000_000 ? "#10b981" : item.amount > 200_000 ? "#f59e0b" : "#6366f1";
      }

      // Sankey proportional width
      let edgeStrokeWidth = isSelectedPath ? 3.5 : 2;
      if (lens === "volume") {
        edgeStrokeWidth = Math.max(2, Math.min(9, (item.share / 100) * 18));
      } else if (lens === "revenue") {
        edgeStrokeWidth = Math.max(2, Math.min(8.5, (item.amount / (root.amount || 1)) * 20));
      }

      const particleSpeed = isCritical ? 2.0 : Math.max(2.0, 5.5 - (item.share / 100) * 4);
      const particleCount = item.share > 20 ? 2 : 1;

      const edgeLabel =
        lens === "revenue"
          ? formatCurrencyDinars(item.amount).compact
          : lens === "sla"
            ? `${fmtPct(effectiveRate)}`
            : `${fmtPct(item.share)}`;

      resultEdges.push({
        id: `edge-${parentId}-${item.id}`,
        source: parentId,
        target: item.id,
        type: "scorecardEdge",
        data: {
          color: edgeColor,
          isWarning,
          isSelectedPath,
          isDimmed: isEdgeDimmed,
          shareText: edgeLabel,
          volumeText: fmtN(item.total),
          strokeWidth: edgeStrokeWidth,
          particleSpeed,
          particleCount,
          targetId: item.id,
          onSelect: (id) => onSelect(id, false),
          orientation,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isWarning ? "#f43f5e" : edgeColor,
          width: 14,
          height: 14,
        },
      });
    }

    return { centerOffset };
  }

  placeNode(root, 0, 40);

  return { nodes: resultNodes, edges: resultEdges };
}
