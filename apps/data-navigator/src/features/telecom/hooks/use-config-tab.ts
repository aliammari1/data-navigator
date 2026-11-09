"use client";

import { useCallback, useState } from "react";
import { fetchUnclassifiedCanalCombos as fetchUnclassifiedCanalCombosQuery } from "@/features/telecom/lib/queries";
import { useTelecomStore } from "@/features/telecom/store";
import type * as Types from "@/features/telecom/types";

export type ConfigSection = "status" | "rules" | "revenue" | "canals" | "storage";

export function useConfigTab(tableName: string) {
  const [section, setSection] = useState<ConfigSection>("status");
  const canalRules = useTelecomStore((s) => s.canalRules);
  const setCanalRules = useTelecomStore((s) => s.setCanalRules);

  const fetchUnclassifiedCanalCombos = useCallback(
    async (
      mapping: Types.ColumnMapping,
      _rules: Types.CanalRule[],
    ): Promise<Types.UnclassifiedCanalCombo[]> =>
      tableName ? fetchUnclassifiedCanalCombosQuery(tableName, mapping) : [],
    [tableName],
  );

  return {
    section,
    setSection,
    canalRules,
    setCanalRules,
    fetchUnclassifiedCanalCombos,
  };
}
