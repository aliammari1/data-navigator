"use client";

import { useCallback, useMemo, useState } from "react";
import {
  buildDeepHierarchy,
  findNodeById,
  type ScorecardSortBy,
  type ScorecardSortDir,
  selectOverviewRoots,
} from "@/features/telecom/lib/overview-model";
import type * as Types from "@/features/telecom/types";

export function useHierarchicalScorecardTable(
  canals: Types.CanalSummary[],
  selectedCanalId: string | null,
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>,
) {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set(["recharge"]));
  const [searchQuery, setSearchQuery] = useState("");
  const [operationalFilter, setOperationalFilter] = useState<"all" | "high_revenue">("all");
  const [sortBy, setSortBy] = useState<ScorecardSortBy>("volume");
  const [sortDir, setSortDir] = useState<ScorecardSortDir>("desc");

  const deepTree = useMemo(() => buildDeepHierarchy(canals, leafStats), [canals, leafStats]);

  const handleSort = (column: ScorecardSortBy) => {
    if (sortBy === column) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(column);
      setSortDir(column === "rate" ? "asc" : "desc");
    }
  };

  const toggleNodeExpand = useCallback((nodeId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const expandAll = useCallback(() => {
    const allIds: string[] = [];
    function collect(nodes: ReturnType<typeof buildDeepHierarchy>) {
      for (const n of nodes) {
        if (n.children && n.children.length > 0) {
          allIds.push(n.id);
          collect(n.children);
        }
      }
    }
    collect(deepTree);
    setExpandedGroups(new Set(allIds));
  }, [deepTree]);

  const collapseAll = useCallback(() => {
    setExpandedGroups(new Set());
  }, []);

  const displayedTree = useMemo(
    () => selectOverviewRoots(deepTree, searchQuery, operationalFilter, sortBy, sortDir),
    [deepTree, searchQuery, operationalFilter, sortBy, sortDir],
  );

  const selectedItem = useMemo(() => {
    if (!selectedCanalId) return null;
    return findNodeById(deepTree, selectedCanalId);
  }, [deepTree, selectedCanalId]);

  return {
    expandedGroups,
    searchQuery,
    setSearchQuery,
    operationalFilter,
    setOperationalFilter,
    sortBy,
    sortDir,
    handleSort,
    toggleNodeExpand,
    expandAll,
    collapseAll,
    displayedTree,
    selectedItem,
  };
}
