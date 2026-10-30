"use client";

import { useMemo } from "react";
import {
  aggregateSelectedOverviewMetrics,
  buildDeepHierarchy,
  buildOverviewFlowRoot,
  type CanalHierarchyItem,
  findAnomalousOverviewIds,
  findOverviewBottlenecks,
  findOverviewHierarchyItem,
  findOverviewSearchMatches,
  getOverviewAncestryPath,
  getOverviewStatusPresentation,
  getOverviewSubtreeIds,
} from "@/features/telecom/lib/overview-model";
import type * as Types from "@/features/telecom/types";

export function useOverviewFlowHierarchy(props: {
  canals: Types.CanalSummary[];
  kpi: Types.KPISummary | null;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
  selectedCanalId: string | null;
  comparingNodeId: string | null;
  multiSelectedIds: Set<string>;
  searchQuery: string;
  isolatedBranchId: string | null;
  selectedHour: number | null;
}) {
  const {
    canals,
    kpi,
    leafStats,
    selectedCanalId,
    comparingNodeId,
    multiSelectedIds,
    searchQuery,
    isolatedBranchId,
    selectedHour,
  } = props;

  const deepTree = useMemo(() => buildDeepHierarchy(canals, leafStats), [canals, leafStats]);

  const rootNode = useMemo<CanalHierarchyItem>(
    () => buildOverviewFlowRoot(canals, kpi, deepTree, selectedHour),
    [canals, deepTree, kpi, selectedHour],
  );

  const effectiveRoot = useMemo<CanalHierarchyItem>(() => {
    if (!isolatedBranchId) return rootNode;
    return findOverviewHierarchyItem(rootNode, isolatedBranchId) ?? rootNode;
  }, [rootNode, isolatedBranchId]);

  const selectedItem = useMemo(() => {
    if (!selectedCanalId) return null;
    return findOverviewHierarchyItem(rootNode, selectedCanalId);
  }, [rootNode, selectedCanalId]);

  const selectedStatusPresentation = selectedItem
    ? getOverviewStatusPresentation(selectedItem)
    : null;

  const comparingItem = useMemo(() => {
    if (!comparingNodeId) return null;
    return findOverviewHierarchyItem(rootNode, comparingNodeId);
  }, [rootNode, comparingNodeId]);

  const { activeNodeIds, breadcrumbs } = useMemo(() => {
    if (!selectedCanalId) {
      return { activeNodeIds: new Set<string>(), breadcrumbs: [] as CanalHierarchyItem[] };
    }
    const lineage = getOverviewAncestryPath(rootNode, selectedCanalId) ?? [];
    const subtree = selectedItem ? getOverviewSubtreeIds(selectedItem) : [];
    const set = new Set<string>([...lineage.map((l) => l.id), ...subtree]);
    if (comparingNodeId) set.add(comparingNodeId);
    for (const mId of multiSelectedIds) set.add(mId);
    return { activeNodeIds: set, breadcrumbs: lineage };
  }, [rootNode, selectedCanalId, selectedItem, comparingNodeId, multiSelectedIds]);

  const matchingNodeIds = useMemo(
    () => findOverviewSearchMatches(effectiveRoot, searchQuery),
    [effectiveRoot, searchQuery],
  );

  const anomalousIds = useMemo(() => findAnomalousOverviewIds(rootNode), [rootNode]);
  const bottlenecks = useMemo(() => findOverviewBottlenecks(rootNode), [rootNode]);
  const multiAggregatedMetrics = useMemo(
    () => aggregateSelectedOverviewMetrics(rootNode, multiSelectedIds),
    [multiSelectedIds, rootNode],
  );

  return {
    deepTree,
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
  };
}
