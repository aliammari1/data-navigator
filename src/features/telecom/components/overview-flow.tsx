"use client";

import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getSmoothStepPath,
  Handle,
  MarkerType,
  MiniMap,
  type Node,
  type NodeProps,
  NodeToolbar,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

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
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";
import { calculateStatusPercentages } from "@/features/telecom/lib/telecom-math";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import {
  buildDeepHierarchy,
  type CanalHierarchyItem,
  formatAverageTicket,
  formatCurrencyDinars,
} from "./overview-scorecard";

// ─── Operational Lenses & Orientations ────────────────────────────────────────

type FlowLens = "sla" | "volume" | "revenue";
type FlowOrientation = "horizontal" | "vertical";

function getDepthSemanticLabel(depth: number): string {
  switch (depth) {
    case 0:
      return "Trafic Global Télécom";
    case 1:
      return "Catégorie Principale";
    case 2:
      return "Type de Service";
    case 3:
      return "Ligne de Facturation";
    case 4:
      return "Produit & Forfait";
    case 5:
      return "Canal de Distribution";
    default:
      return "Sous-Flux";
  }
}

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

const edgeTypes = {
  scorecardEdge: memo(ScorecardFlowEdgeComponent),
};

// ─── Custom React Flow Scorecard Node Component ───────────────────────────────

interface ScorecardNodeData extends Record<string, unknown> {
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

  const Icon = item.icon ?? Activity;
  const currentSla = Math.min(100, Math.max(0, simulatedSla ?? item.successRate));
  const isSlaMet = currentSla >= 95.0;
  const isSlaWarning = currentSla >= 88.0 && !isSlaMet;
  // Acute bottleneck: high volume + severe SLA degradation (< 90.0%)
  const isBottleneck = currentSla < 90.0 && item.total >= 5000;

  // Lens Accent Colors
  const accentColor = useMemo(() => {
    if (lens === "sla") {
      return isSlaMet ? "#10b981" : isSlaWarning ? "#f59e0b" : "#f43f5e";
    }
    if (lens === "volume") {
      return item.share > 30 ? "#06b6d4" : item.share > 10 ? "#3b82f6" : "#8b5cf6";
    }
    return item.amount > 1_000_000 ? "#10b981" : item.amount > 200_000 ? "#f59e0b" : "#6366f1";
  }, [lens, isSlaMet, isSlaWarning, item.share, item.amount]);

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
            (() => {
              const { pSuccess, pDeclined, pInstance, pRefund, pSubmitted } =
                calculateStatusPercentages(item);
              const sumPct = pSuccess + pDeclined + pInstance + pRefund + pSubmitted;
              const pOther = Math.max(0, 100 - sumPct);
              return (
                <>
                  {pSuccess > 0 && (
                    <div
                      className="bg-emerald-500 h-full"
                      style={{ width: `${pSuccess}%` }}
                      title={`Succès: ${fmtN(item.success)} (${fmtPct(pSuccess)})`}
                    />
                  )}
                  {pDeclined > 0 && (
                    <div
                      className="bg-rose-500 h-full"
                      style={{ width: `${pDeclined}%` }}
                      title={`Échec: ${fmtN(item.declined)} (${fmtPct(pDeclined)})`}
                    />
                  )}
                  {pInstance > 0 && (
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${pInstance}%` }}
                      title={`Instance: ${fmtN(item.instance)} (${fmtPct(pInstance)})`}
                    />
                  )}
                  {pRefund > 0 && (
                    <div
                      className="bg-violet-500 h-full"
                      style={{ width: `${pRefund}%` }}
                      title={`Remboursé: ${fmtN(item.refund)} (${fmtPct(pRefund)})`}
                    />
                  )}
                  {pSubmitted > 0 && (
                    <div
                      className="bg-blue-500 h-full"
                      style={{ width: `${pSubmitted}%` }}
                      title={`Confirmé: ${fmtN(item.submitted)} (${fmtPct(pSubmitted)})`}
                    />
                  )}
                  {pOther > 0.05 && (
                    <div
                      className="bg-slate-400/50 dark:bg-slate-600/50 h-full"
                      style={{ width: `${pOther}%` }}
                      title={`Autre / En cours: ${fmtPct(pOther)}`}
                    />
                  )}
                </>
              );
            })()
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

const nodeTypes = {
  scorecardNode: memo(ScorecardFlowNodeComponent),
};

// ─── Tidy Tree Layout Algorithm (Supporting Horizontal & Vertical) ────────────

function computeTreeLayout(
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
        edgeColor =
          effectiveRate >= 95.0 ? "#10b981" : effectiveRate >= 88.0 ? "#f59e0b" : "#f43f5e";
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

// ─── Hierarchy Helpers ────────────────────────────────────────────────────────

function getAncestryPath(root: CanalHierarchyItem, targetId: string): CanalHierarchyItem[] | null {
  if (root.id === targetId) return [root];
  for (const child of root.children ?? []) {
    const sub = getAncestryPath(child, targetId);
    if (sub) {
      return [root, ...sub];
    }
  }
  return null;
}

function getSubtreeIds(node: CanalHierarchyItem): string[] {
  const ids: string[] = [node.id];
  for (const child of node.children ?? []) {
    ids.push(...getSubtreeIds(child));
  }
  return ids;
}

function findHierarchyItem(root: CanalHierarchyItem, id: string): CanalHierarchyItem | null {
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    const found = findHierarchyItem(child, id);
    if (found) return found;
  }
  return null;
}

// ─── Flow Canvas Internal View Component ──────────────────────────────────────

function OverviewFlowCanvas({
  canals,
  kpi,
  hourly,
  selectedCanalId,
  onSelectCanal,
  leafStats,
}: {
  canals: Types.CanalSummary[];
  kpi: Types.KPISummary | null;
  hourly: Types.HourlyRow[];
  selectedCanalId: string | null;
  onSelectCanal: (id: string | null) => void;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const { fitView } = useReactFlow();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(["root", "bill"]));
  const expandedIdsRef = useRef(expandedIds);
  expandedIdsRef.current = expandedIds;
  const lastFocusedIdRef = useRef<string | null>(null);

  // Advanced Visual Controls
  const [lens, setLens] = useState<FlowLens>("sla");
  const [orientation, setOrientation] = useState<FlowOrientation>("horizontal");
  const [density, setDensity] = useState<"detailed" | "compact">("detailed");

  // Flow Modes: Isolation & Comparison & Multi-Selection (Centralized Store)
  const isolatedBranchId = useTelecomTimeStore((s) => s.isolatedBranchId);
  const setIsolatedBranchId = useTelecomTimeStore((s) => s.setIsolatedBranchId);
  const [comparingNodeId, setComparingNodeId] = useState<string | null>(null);
  const [multiSelectedIds, setMultiSelectedIds] = useState<Set<string>>(new Set());

  // 24-Hour Time Travel Scrubber (Centralized Store)
  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const isPlayingScrubber = useTelecomTimeStore((s) => s.isPlayingScrubber);
  const setIsPlayingScrubber = useTelecomTimeStore((s) => s.setIsPlayingScrubber);
  const togglePlayScrubber = useTelecomTimeStore((s) => s.togglePlayScrubber);

  // What-If SLA Simulator Map (Centralized Store)
  const storeSimulatedSlaMap = useTelecomTimeStore((s) => s.simulatedSlaMap);
  const simulatedSlaMap = useMemo(
    () => new Map(Object.entries(storeSimulatedSlaMap)),
    [storeSimulatedSlaMap],
  );

  // Search & Spotlight
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);

  // Inspector & State
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Deep Hierarchy Construction
  const deepTree = useMemo(() => buildDeepHierarchy(canals, leafStats), [canals, leafStats]);

  // Global Virtual Root Node (Dynamic with Time Scrubber if active)
  const rootNode = useMemo<CanalHierarchyItem>(() => {
    const grandTotal = kpi?.totalTransactions ?? canals.reduce((s, c) => s + c.total, 0);
    const grandSuccess = kpi?.successCount ?? canals.reduce((s, c) => s + c.success, 0);
    const grandDeclined = kpi?.declinedCount ?? canals.reduce((s, c) => s + c.declined, 0);
    const grandInstance = kpi?.instanceCount ?? canals.reduce((s, c) => s + c.instance, 0);
    const grandRefund = kpi?.refundCount ?? canals.reduce((s, c) => s + c.refund, 0);
    const grandSubmitted = kpi?.submittedCount ?? canals.reduce((s, c) => s + c.submitted, 0);
    const grandAmount = kpi?.totalAmount ?? canals.reduce((s, c) => s + c.amount, 0);

    return {
      id: "root",
      name: selectedHour !== null ? `Trafic Global (${selectedHour}h:00)` : "Trafic Global Télécom",
      depth: 0,
      icon: Layers,
      color: "#6366f1",
      total: grandTotal,
      success: grandSuccess,
      declined: grandDeclined,
      instance: grandInstance,
      refund: grandRefund,
      submitted: grandSubmitted,
      amount: grandAmount,
      avgAmount:
        grandSuccess > 0
          ? grandAmount / grandSuccess
          : grandTotal > 0
            ? grandAmount / grandTotal
            : 0,
      successRate: grandTotal > 0 ? (grandSuccess / grandTotal) * 100 : 0,
      share: 100,
      isParent: true,
      children: deepTree,
    };
  }, [canals, deepTree, kpi, selectedHour]);

  // Effective Root Node (considering Isolation Mode)
  const effectiveRoot = useMemo<CanalHierarchyItem>(() => {
    if (!isolatedBranchId) return rootNode;
    return findHierarchyItem(rootNode, isolatedBranchId) ?? rootNode;
  }, [rootNode, isolatedBranchId]);

  // Selected Node Item Lookup
  const selectedItem = useMemo(() => {
    if (!selectedCanalId) return null;
    return findHierarchyItem(rootNode, selectedCanalId);
  }, [rootNode, selectedCanalId]);

  // Comparing Node Item Lookup
  const comparingItem = useMemo(() => {
    if (!comparingNodeId) return null;
    return findHierarchyItem(rootNode, comparingNodeId);
  }, [rootNode, comparingNodeId]);

  // Active Lineage Path & Subtree for highlighting
  const { activeNodeIds, breadcrumbs } = useMemo(() => {
    if (!selectedCanalId) {
      return { activeNodeIds: new Set<string>(), breadcrumbs: [] };
    }
    const lineage = getAncestryPath(rootNode, selectedCanalId) ?? [];
    const subtree = selectedItem ? getSubtreeIds(selectedItem) : [];
    const set = new Set<string>([...lineage.map((l) => l.id), ...subtree]);
    if (comparingNodeId) set.add(comparingNodeId);
    for (const mId of multiSelectedIds) set.add(mId);
    return { activeNodeIds: set, breadcrumbs: lineage };
  }, [rootNode, selectedCanalId, selectedItem, comparingNodeId, multiSelectedIds]);

  // Search matching node IDs
  const matchingNodeIds = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];
    const matched: string[] = [];
    function scan(n: CanalHierarchyItem) {
      if (n.name.toLowerCase().includes(q)) matched.push(n.id);
      n.children?.forEach(scan);
    }
    scan(effectiveRoot);
    return matched;
  }, [effectiveRoot, searchQuery]);

  // Anomaly Radar: Detect channels with extreme deviation
  const anomalousIds = useMemo(() => {
    const set = new Set<string>();
    function scan(n: CanalHierarchyItem) {
      // Statistical outlier: severe failure (< 85%) or heavy volume with SLA < 90%
      if (n.id !== "root" && (n.successRate < 85.0 || (n.total > 15000 && n.successRate < 90.0))) {
        set.add(n.id);
      }
      n.children?.forEach(scan);
    }
    scan(rootNode);
    return set;
  }, [rootNode]);

  // Network Bottleneck Detection (High volume + acute SLA deficit)
  const bottlenecks = useMemo(() => {
    const list: CanalHierarchyItem[] = [];
    const minVol = Math.max(10, Math.round(rootNode.total * 0.05));
    function scan(n: CanalHierarchyItem) {
      if (n.successRate < 90.0 && n.total >= minVol && n.id !== "root") {
        list.push(n);
      }
      n.children?.forEach(scan);
    }
    scan(rootNode);
    return list.sort((a, b) => a.successRate - b.successRate);
  }, [rootNode]);

  // Multi-Selection Aggregator Metrics
  const multiAggregatedMetrics = useMemo(() => {
    if (multiSelectedIds.size === 0) return null;
    let totalVol = 0;
    let totalSuccess = 0;
    let totalDeclined = 0;
    let totalAmount = 0;
    for (const id of multiSelectedIds) {
      const itm = findHierarchyItem(rootNode, id);
      if (itm) {
        totalVol += itm.total;
        totalSuccess += itm.success;
        totalDeclined += itm.declined;
        totalAmount += itm.amount;
      }
    }
    const rate = totalVol > 0 ? (totalSuccess / totalVol) * 100 : 0;
    const avg =
      totalSuccess > 0 ? totalAmount / totalSuccess : totalVol > 0 ? totalAmount / totalVol : 0;
    return {
      count: multiSelectedIds.size,
      totalVol,
      totalSuccess,
      totalDeclined,
      totalAmount,
      rate,
      avg,
      estLoss: totalDeclined * avg,
    };
  }, [multiSelectedIds, rootNode]);

  // Node Selection Callback (supports Shift-Click multi-selection)
  const handleSelectNode = useCallback(
    (id: string, isShift: boolean) => {
      if (isShift) {
        setMultiSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      } else {
        onSelectCanal(id === "root" ? null : id);
        if (multiSelectedIds.size > 0 && !multiSelectedIds.has(id)) {
          setMultiSelectedIds(new Set());
        }
      }
    },
    [onSelectCanal, multiSelectedIds],
  );

  // Automatic camera zooming and framing for any node or branch
  const handleFocusNode = useCallback(
    (id: string, options?: { willBeExpanded?: boolean; forceRecenter?: boolean }) => {
      const targetHierarchyItem = findHierarchyItem(rootNode, id);
      if (!targetHierarchyItem) return;

      const ancestry = getAncestryPath(rootNode, id) ?? [];
      const parent = ancestry.length >= 2 ? ancestry[ancestry.length - 2] : null;

      // Expand ancestry only if missing, avoiding redundant state mutations
      setExpandedIds((prev) => {
        const missing = ancestry.some((a) => !prev.has(a.id));
        if (!missing) return prev;
        const next = new Set(prev);
        for (const a of ancestry) next.add(a.id);
        return next;
      });

      // Target nodes to frame with native automatic zooming
      const childNodes = targetHierarchyItem.children?.map((c) => ({ id: c.id })) ?? [];
      const isExpanded = options?.willBeExpanded ?? expandedIdsRef.current.has(id);

      const nodesToFit: { id: string }[] = [{ id }];
      if (childNodes.length > 0 && isExpanded) {
        // Frame the node together with its revealed child branch
        nodesToFit.push(...childNodes);
      } else if (parent) {
        // Frame the node along with its immediate parent for hierarchical context
        nodesToFit.unshift({ id: parent.id });
      }

      // Trigger automatic zooming via React Flow's native fitView engine
      setTimeout(() => {
        fitView({
          nodes: nodesToFit,
          padding: 0.28,
          maxZoom: 0.95,
          minZoom: 0.35,
          duration: 450,
        });
      }, 75);
    },
    [rootNode, fitView],
  );

  // Node Toggling with automatic camera framing
  const handleToggle = useCallback(
    (id: string) => {
      let willBeExpanded = false;
      setExpandedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
          willBeExpanded = false;
        } else {
          next.add(id);
          willBeExpanded = true;
        }
        return next;
      });

      // Automatically zoom and frame the toggled node and its branch
      handleFocusNode(id, { willBeExpanded });
    },
    [handleFocusNode],
  );

  // Auto-focus node when selectedCanalId changes from shared store / cross-window
  useEffect(() => {
    if (selectedCanalId) {
      if (lastFocusedIdRef.current !== selectedCanalId) {
        lastFocusedIdRef.current = selectedCanalId;
        handleFocusNode(selectedCanalId);
      }
      setIsInspectorOpen(true);
    } else {
      lastFocusedIdRef.current = null;
    }
  }, [selectedCanalId, handleFocusNode]);

  const handleInspect = useCallback(
    (id: string) => {
      onSelectCanal(id === "root" ? null : id);
      setIsInspectorOpen(true);
    },
    [onSelectCanal],
  );

  const handleStartCompare = useCallback((id: string) => {
    setComparingNodeId(id);
    setIsInspectorOpen(true);
  }, []);

  const handleIsolateBranch = useCallback(
    (id: string) => {
      setIsolatedBranchId(id);
      onSelectCanal(id);
      setTimeout(() => fitView({ padding: 0.2, duration: 450 }), 50);
    },
    [onSelectCanal, fitView, setIsolatedBranchId],
  );

  const handleClearIsolation = useCallback(() => {
    setIsolatedBranchId(null);
    setTimeout(() => fitView({ padding: 0.15, duration: 450 }), 50);
  }, [fitView, setIsolatedBranchId]);

  // Compute Layout
  const { nodes, edges } = useMemo(() => {
    return computeTreeLayout(
      effectiveRoot,
      expandedIds,
      selectedCanalId,
      comparingNodeId,
      multiSelectedIds,
      activeNodeIds,
      density,
      lens,
      orientation,
      searchQuery,
      anomalousIds,
      simulatedSlaMap,
      handleToggle,
      handleSelectNode,
      handleFocusNode,
      handleInspect,
      handleStartCompare,
      handleIsolateBranch,
    );
  }, [
    effectiveRoot,
    expandedIds,
    selectedCanalId,
    comparingNodeId,
    multiSelectedIds,
    activeNodeIds,
    density,
    lens,
    orientation,
    searchQuery,
    anomalousIds,
    simulatedSlaMap,
    handleToggle,
    handleSelectNode,
    handleFocusNode,
    handleInspect,
    handleStartCompare,
    handleIsolateBranch,
  ]);

  // Presets
  const _handleResetView = useCallback(() => {
    setExpandedIds(new Set(["root", "recharge", "bill", "vfp"]));
    onSelectCanal(null);
    setComparingNodeId(null);
    setIsolatedBranchId(null);
    setMultiSelectedIds(new Set());
    setSelectedHour(null);
    setIsPlayingScrubber(false);
    setSearchQuery("");
    setTimeout(() => fitView({ padding: 0.15, duration: 450 }), 60);
  }, [fitView, onSelectCanal, setIsolatedBranchId, setSelectedHour, setIsPlayingScrubber]);

  const handleExpandAll = useCallback(() => {
    const allIds: string[] = [effectiveRoot.id];
    function collect(n: CanalHierarchyItem) {
      if (n.children && n.children.length > 0) {
        allIds.push(n.id);
        n.children.forEach(collect);
      }
    }
    collect(effectiveRoot);
    setExpandedIds(new Set(allIds));
    setTimeout(() => fitView({ padding: 0.12, duration: 450 }), 60);
  }, [fitView, effectiveRoot]);

  const handleCollapseAll = useCallback(() => {
    setExpandedIds(new Set([effectiveRoot.id]));
    onSelectCanal(null);
    setTimeout(() => fitView({ padding: 0.25, duration: 400 }), 60);
  }, [fitView, effectiveRoot.id, onSelectCanal]);

  // Triage Bottlenecks
  const handleTriageBottlenecks = useCallback(() => {
    if (bottlenecks.length === 0) return;
    const idsToExpand = new Set<string>([rootNode.id]);
    for (const b of bottlenecks) {
      const path = getAncestryPath(rootNode, b.id) ?? [];
      for (const p of path) idsToExpand.add(p.id);
    }
    setExpandedIds(idsToExpand);

    const worst = bottlenecks[0];
    if (worst) {
      onSelectCanal(worst.id);
      setIsInspectorOpen(true);
      setTimeout(() => handleFocusNode(worst.id, { forceRecenter: true }), 80);
    }
  }, [bottlenecks, rootNode, onSelectCanal, handleFocusNode]);

  // Triage Anomalies
  const handleTriageAnomalies = useCallback(() => {
    if (anomalousIds.size === 0) return;
    const idsToExpand = new Set<string>([rootNode.id]);
    for (const aId of anomalousIds) {
      const path = getAncestryPath(rootNode, aId) ?? [];
      for (const p of path) idsToExpand.add(p.id);
    }
    setExpandedIds(idsToExpand);
    const first = Array.from(anomalousIds)[0];
    if (first) {
      onSelectCanal(first);
      setIsInspectorOpen(true);
      setTimeout(() => handleFocusNode(first, { forceRecenter: true }), 80);
    }
  }, [anomalousIds, rootNode, onSelectCanal, handleFocusNode]);

  // Cycle search matches
  const handleCycleSearch = useCallback(
    (direction: "next" | "prev") => {
      if (matchingNodeIds.length === 0) return;
      const nextIdx =
        direction === "next"
          ? (searchMatchIndex + 1) % matchingNodeIds.length
          : (searchMatchIndex - 1 + matchingNodeIds.length) % matchingNodeIds.length;

      setSearchMatchIndex(nextIdx);
      const targetId = matchingNodeIds[nextIdx];
      if (targetId) {
        handleFocusNode(targetId, { forceRecenter: true });
        onSelectCanal(targetId);
      }
    },
    [matchingNodeIds, searchMatchIndex, handleFocusNode, onSelectCanal],
  );

  // Copy node summary to clipboard
  const handleCopySummary = useCallback(() => {
    if (!selectedItem) return;
    const estLoss = selectedItem.declined * selectedItem.avgAmount;
    const text = `[AUDIT OPÉRATIONNEL FLUX TÉLÉCOM]\nFlux: ${selectedItem.name}\nNiveau: ${getDepthSemanticLabel(selectedItem.depth)}\nVolume Traité: ${fmtN(selectedItem.total)} (${fmtPct(selectedItem.share)} du trafic global)\nTaux de Succès: ${fmtPct(selectedItem.successRate)} (SLA Cible 95.0%)\nChiffre d'Affaires: ${formatCurrencyDinars(selectedItem.amount).full}\nTicket Moyen: ${formatAverageTicket(selectedItem.avgAmount)}\nÉchecs: ${fmtN(selectedItem.declined)} | En Instance: ${fmtN(selectedItem.instance)}\nManque à Gagner Estimé: ${formatCurrencyDinars(estLoss).full}`;

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    }
  }, [selectedItem]);

  // Initial fit view
  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ padding: 0.18, duration: 500 });
    }, 100);
    return () => clearTimeout(timer);
  }, [fitView]);

  // Keyboard navigation
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (comparingNodeId) setComparingNodeId(null);
        else if (multiSelectedIds.size > 0) setMultiSelectedIds(new Set());
        else onSelectCanal(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [comparingNodeId, multiSelectedIds, onSelectCanal]);

  // Hourly breakdown calculation
  const hourlyBars = useMemo(() => {
    if (!selectedItem || hourly.length === 0) return [];
    const ratio = selectedItem.share / 100;
    const maxVal = Math.max(...hourly.map((h) => h.total * ratio), 1);
    return hourly.map((h) => ({
      hour: h.hour,
      total: Math.round(h.total * ratio),
      pct: Math.min(100, Math.round(((h.total * ratio) / maxVal) * 100)),
    }));
  }, [selectedItem, hourly]);

  return (
    <div className="relative h-[760px] w-full rounded-2xl border border-border/80 bg-card overflow-hidden shadow-2xs">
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
                  multiAggregatedMetrics.rate >= 95 ? "text-emerald-500" : "text-rose-500",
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
        colorMode="dark"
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
          color="rgba(148, 163, 184, 0.15)"
        />
        <Controls
          showInteractive={false}
          position="bottom-left"
          className="!bg-card/95 !border !border-border/80 !shadow-lg !rounded-xl overflow-hidden [&>button]:!bg-card [&>button]:!border-border/60 [&>button]:!fill-foreground [&>button]:hover:!bg-muted"
        />
        <MiniMap
          position="bottom-right"
          bgColor="oklch(0.205 0.03 209)"
          maskColor="rgba(10, 21, 24, 0.60)"
          maskStrokeColor="oklch(0.675 0.16 266 / 50%)"
          nodeColor={(n) => {
            const item = (n.data as unknown as ScorecardNodeData)?.item;
            if (!item) return "#38bdf8";
            if (item.id === "root") return "#6366f1";
            if (item.successRate >= 95.0) return "#10b981";
            if (item.successRate >= 88.0) return "#f59e0b";
            return "#f43f5e";
          }}
          nodeStrokeColor="rgba(255, 255, 255, 0.5)"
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
                <span
                  className={comparingItem.successRate >= 95 ? "text-emerald-500" : "text-rose-500"}
                >
                  {fmtPct(comparingItem.successRate)}
                </span>
                <span className="text-muted-foreground mx-1.5">vs</span>
                <span
                  className={selectedItem.successRate >= 95 ? "text-emerald-500" : "text-rose-500"}
                >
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
            {selectedItem.total > comparingItem.total
              ? `Le flux B (${selectedItem.name}) traite ${(selectedItem.total / (comparingItem.total || 1)).toFixed(1)}x plus de transactions que le flux A.`
              : `Le flux A (${comparingItem.name}) domine le volume face au flux B.`}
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
                    selectedItem.successRate >= 95
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : selectedItem.successRate >= 80
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : "bg-rose-500/15 text-rose-500",
                  )}
                >
                  {fmtPct(selectedItem.successRate)}
                </span>
              </div>
              <div className="text-[10px] text-muted-foreground flex items-center justify-between">
                <span>Cible contractuelle : 95.0%</span>
                <span className="font-medium">
                  {selectedItem.successRate >= 95.0 ? (
                    <span className="text-emerald-500 font-bold">✓ Conforme</span>
                  ) : (
                    <span className="text-rose-500 font-bold">
                      -{(95.0 - selectedItem.successRate).toFixed(1)} pt sous SLA
                    </span>
                  )}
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
                {selectedItem.total > 0
                  ? (() => {
                      const { pSuccess, pDeclined, pInstance, pRefund, pSubmitted } =
                        calculateStatusPercentages(selectedItem);
                      const sumPct = pSuccess + pDeclined + pInstance + pRefund + pSubmitted;
                      const pOther = Math.max(0, 100 - sumPct);
                      return (
                        <>
                          {pSuccess > 0 && (
                            <div
                              className="bg-emerald-500 h-full"
                              style={{ width: `${pSuccess}%` }}
                              title={`Succès: ${fmtN(selectedItem.success)} (${fmtPct(pSuccess)})`}
                            />
                          )}
                          {pDeclined > 0 && (
                            <div
                              className="bg-rose-500 h-full"
                              style={{ width: `${pDeclined}%` }}
                              title={`Échec: ${fmtN(selectedItem.declined)} (${fmtPct(pDeclined)})`}
                            />
                          )}
                          {pInstance > 0 && (
                            <div
                              className="bg-amber-500 h-full"
                              style={{ width: `${pInstance}%` }}
                              title={`Instance: ${fmtN(selectedItem.instance)} (${fmtPct(pInstance)})`}
                            />
                          )}
                          {pRefund > 0 && (
                            <div
                              className="bg-violet-500 h-full"
                              style={{ width: `${pRefund}%` }}
                              title={`Remboursé: ${fmtN(selectedItem.refund)} (${fmtPct(pRefund)})`}
                            />
                          )}
                          {pSubmitted > 0 && (
                            <div
                              className="bg-blue-500 h-full"
                              style={{ width: `${pSubmitted}%` }}
                              title={`Confirmé: ${fmtN(selectedItem.submitted)} (${fmtPct(pSubmitted)})`}
                            />
                          )}
                          {pOther > 0.05 && (
                            <div
                              className="bg-slate-400/50 dark:bg-slate-600/50 h-full"
                              style={{ width: `${pOther}%` }}
                              title={`Autre / En cours: ${fmtPct(pOther)}`}
                            />
                          )}
                        </>
                      );
                    })()
                  : null}
              </div>

              <div
                className={cn(
                  "grid gap-1 text-[10px] tabular-nums pt-1 text-center",
                  selectedItem.refund > 0 || selectedItem.submitted > 0
                    ? "grid-cols-5"
                    : "grid-cols-3",
                )}
              >
                <div className="rounded bg-emerald-500/10 p-1 text-emerald-600 dark:text-emerald-400 font-bold">
                  <div>{fmtN(selectedItem.success)}</div>
                  <div className="text-[9px] font-normal">Succès</div>
                </div>
                <div className="rounded bg-rose-500/10 p-1 text-rose-500 font-bold">
                  <div>{fmtN(selectedItem.declined)}</div>
                  <div className="text-[9px] font-normal">Refusé</div>
                </div>
                <div className="rounded bg-amber-500/10 p-1 text-amber-600 dark:text-amber-400 font-bold">
                  <div>{fmtN(selectedItem.instance)}</div>
                  <div className="text-[9px] font-normal">Instance</div>
                </div>
                {(selectedItem.refund > 0 || selectedItem.submitted > 0) && (
                  <>
                    <div className="rounded bg-violet-500/10 p-1 text-violet-600 dark:text-violet-400 font-bold">
                      <div>{fmtN(selectedItem.refund)}</div>
                      <div className="text-[9px] font-normal">Remboursé</div>
                    </div>
                    <div className="rounded bg-blue-500/10 p-1 text-blue-600 dark:text-blue-400 font-bold">
                      <div>{fmtN(selectedItem.submitted)}</div>
                      <div className="text-[9px] font-normal">Confirmé</div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Mini 24h Hourly Profile Sparkline */}
            {hourlyBars.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-border/50">
                <div className="flex items-center justify-between text-[10px] text-muted-foreground font-semibold">
                  <span>Profil Horaire Estimé (0h – 23h)</span>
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
                      title={`${b.hour}h : ~${fmtN(b.total)} txns`}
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

// ─── Master Export Component ──────────────────────────────────────────────────

export const OverviewFlow = memo(function OverviewFlow({
  canals,
  kpi,
  hourly,
  leafStats,
}: {
  canals: Types.CanalSummary[];
  kpi: Types.KPISummary | null;
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  m: Types.ColumnMapping;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const selectedCanalId = useTelecomTimeStore((s) => s.selectedCanalId);
  const setSelectedCanalId = useTelecomTimeStore((s) => s.setSelectedCanalId);

  return (
    <div className="space-y-4">
      <ReactFlowProvider>
        <OverviewFlowCanvas
          canals={canals}
          kpi={kpi}
          hourly={hourly}
          selectedCanalId={selectedCanalId}
          onSelectCanal={setSelectedCanalId}
          leafStats={leafStats}
        />
      </ReactFlowProvider>
    </div>
  );
});
