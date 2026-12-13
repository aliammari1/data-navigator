"use client";

import { useEffect, useState } from "react";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import type { SpecChannelCount } from "../../domain/queries";
import { SPEC_CHANNEL_SECTIONS } from "../../domain/spec-channel-sections";
import type { TelecomChannelSpec } from "../../domain/telecom-spec-schema";
import type * as Types from "../../domain/types";

/** Per-section channel counts of the dataset under the active spec. */
export interface SpecChannelCounts {
  total: number;
  sections: Record<string, SpecChannelCount[]>;
}

export interface UseCanalDetectorOptions {
  mapping: Types.ColumnMapping;
  statusMapping: Types.StatusMapping[];
  fetchSpecChannelCounts: (
    mapping: Types.ColumnMapping,
    sections: readonly { id: string; channels: readonly TelecomChannelSpec[] }[],
    statusMapping: Types.StatusMapping[],
  ) => Promise<SpecChannelCounts>;
  fetchUnclassifiedCanalCombos: (
    mapping: Types.ColumnMapping,
  ) => Promise<Types.UnclassifiedCanalCombo[]>;
}

const EMPTY_COUNTS: SpecChannelCounts = { total: 0, sections: {} };

/** Counts how the dataset falls into each spec channel, and what matches none. */
export function useCanalDetector({
  mapping,
  statusMapping,
  fetchSpecChannelCounts,
  fetchUnclassifiedCanalCombos,
}: UseCanalDetectorOptions) {
  const spec = useTelecomSpecStore((s) => s.spec);
  const [counts, setCounts] = useState<SpecChannelCounts>(EMPTY_COUNTS);
  const [unknownCombos, setUnknownCombos] = useState<Types.UnclassifiedCanalCombo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey triggers a manual rescan
  useEffect(() => {
    let cancelled = false;
    const sections = SPEC_CHANNEL_SECTIONS.map((section) => ({
      id: section.id,
      channels: section.read(spec),
    }));
    setLoading(true);
    setError(null);
    void Promise.all([
      fetchSpecChannelCounts(mapping, sections, statusMapping),
      fetchUnclassifiedCanalCombos(mapping),
    ])
      .then(([nextCounts, combos]) => {
        if (!cancelled) {
          setCounts(nextCounts);
          setUnknownCombos(combos);
        }
      })
      .catch((cause: Error) => {
        if (!cancelled) {
          setCounts(EMPTY_COUNTS);
          setUnknownCombos([]);
          setError(cause.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    spec,
    mapping,
    statusMapping,
    fetchSpecChannelCounts,
    fetchUnclassifiedCanalCombos,
    refreshKey,
  ]);

  const unknownTotal = unknownCombos.reduce((sum, combo) => sum + combo.total, 0);

  return {
    spec,
    counts,
    unknownCombos,
    unknownTotal,
    loading,
    error,
    refresh: () => setRefreshKey((k) => k + 1),
  };
}
