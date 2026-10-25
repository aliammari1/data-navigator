"use client";

import { useCallback, useMemo, useRef } from "react";
import type { AgentGenerateStructured } from "@/features/telecom/lib/ai-agent";
import { generateTelecomDeckBrief } from "@/features/telecom/lib/deck-ai";
import {
  buildKpiExportRows,
  exportOverviewDatasetFlags,
  exportPanelModels,
} from "@/features/telecom/lib/export-view-model";
import type * as Types from "@/features/telecom/types";

export function useExportPanelModels(
  kpi: Types.KPISummary | null,
  canals: Types.CanalSummary[],
  hourly: Types.HourlyRow[],
  statusData: Types.StatusRow[],
  selectedKpis: Set<keyof Types.KPISummary>,
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>,
  toggles: {
    inclCanals: boolean;
    inclHourly: boolean;
    inclStatus: boolean;
  },
  reportDate: string,
  fileName: string,
  fetchDailyTrend?: () => Promise<Types.DailyTrendRow[]>,
  generateStructured?: AgentGenerateStructured,
) {
  const { insights, revenueGroups } = useMemo(
    () => exportPanelModels(kpi, canals, hourly, statusData),
    [kpi, canals, hourly, statusData],
  );

  const datasetFlags = useMemo(
    () => exportOverviewDatasetFlags(selectedOverviewSections, toggles),
    [selectedOverviewSections, toggles],
  );

  const kpiRows = useCallback(() => buildKpiExportRows(kpi, selectedKpis), [kpi, selectedKpis]);

  const getDailyTrendRows = useCallback(async () => {
    if (!(datasetFlags.includeDailyTrendDataset && fetchDailyTrend)) return [];
    try {
      return await fetchDailyTrend();
    } catch (err) {
      console.error("Daily trend export failed:", err);
      return [];
    }
  }, [fetchDailyTrend, datasetFlags.includeDailyTrendDataset]);

  const briefCacheRef = useRef<Promise<Awaited<
    ReturnType<typeof generateTelecomDeckBrief>
  > | null> | null>(null);
  const prevBriefKeyRef = useRef<string>("");

  const getDeckBrief = useCallback(async () => {
    if (!kpi) return null;
    const currentKey = `${reportDate}:${fileName}:${kpi.totalTransactions}`;
    if (briefCacheRef.current && prevBriefKeyRef.current === currentKey) {
      return briefCacheRef.current;
    }
    prevBriefKeyRef.current = currentKey;
    const promise = generateTelecomDeckBrief(
      {
        reportDate,
        fileName,
        kpi,
        canals,
        hourly,
        statusData,
        revenueGroups,
        selectedKpis: kpiRows().map(([label, value]) => ({ label, value })),
      },
      generateStructured,
    );
    briefCacheRef.current = promise;
    return promise;
  }, [
    kpi,
    reportDate,
    fileName,
    canals,
    hourly,
    statusData,
    revenueGroups,
    kpiRows,
    generateStructured,
  ]);

  return {
    insights,
    revenueGroups,
    datasetFlags,
    kpiRows,
    getDailyTrendRows,
    getDeckBrief,
  };
}
