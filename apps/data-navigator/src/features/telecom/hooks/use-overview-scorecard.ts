"use client";

import { useMemo } from "react";
import { buildDeepHierarchy, findNodeById } from "@/features/telecom/lib/overview-model";
import type * as Types from "@/features/telecom/types";

export function useOverviewScorecard(
  canals: Types.CanalSummary[],
  selectedCanalId: string | null,
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>,
) {
  const deepTree = useMemo(() => buildDeepHierarchy(canals, leafStats), [canals, leafStats]);

  const selectedItem = useMemo(() => {
    if (!selectedCanalId) return null;
    return findNodeById(deepTree, selectedCanalId);
  }, [deepTree, selectedCanalId]);

  return { deepTree, selectedItem };
}
