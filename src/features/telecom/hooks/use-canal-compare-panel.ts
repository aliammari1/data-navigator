"use client";

import { useEffect, useMemo, useState } from "react";
import {
  type CanalCompareResult,
  LEVEL_PRESETS,
  presentCanalComparePanel,
  toCanalCompareResult,
} from "@/features/telecom/lib/canal-compare-model";
import type { SpecChRow } from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";

export function useCanalComparePanel(
  dateFrom: string,
  dateTo: string,
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>,
) {
  const [activePresetId, setActivePresetId] = useState("default");
  const currentPreset = LEVEL_PRESETS.find((p) => p.id === activePresetId) ?? LEVEL_PRESETS[0];
  const activeGroups = currentPreset.groups;
  const [selected, setSelected] = useState<Set<number>>(new Set([0, 1]));
  const [results, setResults] = useState<CanalCompareResult[] | null>(null);
  const [loading, setLoading] = useState(false);

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        if (next.size > 1) next.delete(index);
      } else if (next.size < 4) {
        next.add(index);
      }
      return next;
    });
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setResults(null);
    const groups = [...selected].map((i) => activeGroups[i]).filter(Boolean);
    Promise.all(
      groups.map(async (g) => {
        const res = await fetchSpecChannelStats(g.channels, dateFrom, dateTo);
        return toCanalCompareResult(g, res);
      }),
    )
      .then((r) => {
        if (!cancelled) setResults(r);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, activeGroups, dateFrom, dateTo, fetchSpecChannelStats]);

  const presentation = useMemo(() => presentCanalComparePanel(results), [results]);

  return {
    activePresetId,
    setActivePresetId,
    setSelected,
    currentPreset,
    activeGroups,
    selected,
    toggle,
    loading,
    results,
    ...presentation,
  };
}
