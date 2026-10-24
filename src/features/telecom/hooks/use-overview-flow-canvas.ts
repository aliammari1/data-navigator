"use client";

import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOverviewFlowHierarchy } from "@/features/telecom/hooks/use-overview-flow-hierarchy";
import {
  computeTreeLayout,
  type FlowLens,
  type FlowOrientation,
} from "@/features/telecom/lib/overview-flow-graph";
import {
  buildOverviewFlowAuditClipboardText,
  type CanalHierarchyItem,
  findOverviewHierarchyItem,
  getOverviewAncestryPath,
  presentOverviewFlowHourlyBars,
} from "@/features/telecom/lib/telecom-presentation";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export function useOverviewFlowCanvas({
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
  const simulatedSlaMap = new Map(Object.entries(storeSimulatedSlaMap));

  // Search & Spotlight
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);

  // Inspector & State
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const {
    rootNode,
    effectiveRoot,
    selectedItem,
    selectedStatusPresentation,
    comparingItem,
    activeNodeIds,
    breadcrumbs,
    matchingNodeIds,
    anomalousIds,
    bottlenecks,
    multiAggregatedMetrics,
  } = useOverviewFlowHierarchy({
    canals,
    kpi,
    leafStats,
    selectedCanalId,
    comparingNodeId,
    multiSelectedIds,
    searchQuery,
    isolatedBranchId,
    selectedHour,
  });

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
      const targetHierarchyItem = findOverviewHierarchyItem(rootNode, id);
      if (!targetHierarchyItem) return;

      const ancestry = getOverviewAncestryPath(rootNode, id) ?? [];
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
      const childNodes =
        targetHierarchyItem.children?.map((c: CanalHierarchyItem) => ({ id: c.id })) ?? [];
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
      const path = getOverviewAncestryPath(rootNode, b.id) ?? [];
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
      const path = getOverviewAncestryPath(rootNode, aId) ?? [];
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
  const handleCopySummary = useCallback(async () => {
    if (!selectedItem) return;
    const text = buildOverviewFlowAuditClipboardText(selectedItem);

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setCopiedSummary(false);
    }
  }, [selectedItem]);

  const hourlyBars = presentOverviewFlowHourlyBars(selectedItem, hourly);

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
  return {
    nodes,
    edges,
    lens,
    setLens,
    orientation,
    setOrientation,
    density,
    setDensity,
    isolatedBranchId,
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
    setSearchMatchIndex,
    isInspectorOpen,
    setIsInspectorOpen,
    copiedSummary,
    rootNode,
    effectiveRoot,
    selectedItem,
    selectedStatusPresentation,
    comparingItem,
    activeNodeIds,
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
    selectedCanalId,
    onSelectCanal,
    handleFocusNode,
    handleStartCompare,
    handleIsolateBranch,
    handleInspect,
  };
}
