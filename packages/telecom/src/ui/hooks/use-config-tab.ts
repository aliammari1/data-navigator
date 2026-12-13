"use client";

import { useCallback, useEffect, useState } from "react";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import {
  fetchSpecChannelCounts as fetchSpecChannelCountsQuery,
  fetchUnclassifiedCanalCombos as fetchUnclassifiedCanalCombosQuery,
} from "../../domain/queries";
import type { TelecomChannelSpec } from "../../domain/telecom-spec-schema";
import type * as Types from "../../domain/types";

export type ConfigSection = "status" | "rules" | "revenue" | "canals" | "spec" | "storage";

export function useConfigTab(tableName: string) {
  const [section, setSection] = useState<ConfigSection>("status");
  const [pendingCombo, setPendingCombo] = useState<Types.UnclassifiedCanalCombo | null>(null);
  const specLoaded = useTelecomSpecStore((s) => s.loaded);
  const refreshSpec = useTelecomSpecStore((s) => s.refresh);

  useEffect(() => {
    if (!specLoaded) {
      void refreshSpec();
    }
  }, [specLoaded, refreshSpec]);

  const fetchUnclassifiedCanalCombos = useCallback(
    async (mapping: Types.ColumnMapping): Promise<Types.UnclassifiedCanalCombo[]> =>
      tableName ? fetchUnclassifiedCanalCombosQuery(tableName, mapping) : [],
    [tableName],
  );

  const fetchSpecChannelCounts = useCallback(
    (
      mapping: Types.ColumnMapping,
      sections: readonly { id: string; channels: readonly TelecomChannelSpec[] }[],
      statusMapping: Types.StatusMapping[],
    ) => fetchSpecChannelCountsQuery(tableName, mapping, sections, statusMapping),
    [tableName],
  );

  const createRuleFromCombo = useCallback((combo: Types.UnclassifiedCanalCombo) => {
    setPendingCombo(combo);
    setSection("rules");
  }, []);

  const clearPendingCombo = useCallback(() => setPendingCombo(null), []);

  return {
    section,
    setSection,
    pendingCombo,
    createRuleFromCombo,
    clearPendingCombo,
    fetchUnclassifiedCanalCombos,
    fetchSpecChannelCounts,
  };
}
