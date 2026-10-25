"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useExportPanelModels } from "@/features/telecom/hooks/use-export-panel";
import type { AgentGenerateStructured } from "@/features/telecom/lib/ai-agent";
import type * as Types from "@/features/telecom/types";

export function useExportPanelUi(props: {
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  selectedKpis: Set<keyof Types.KPISummary>;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  reportDate: string;
  fileName: string;
  fetchDailyTrend?: () => Promise<Types.DailyTrendRow[]>;
  generateStructured?: AgentGenerateStructured;
}) {
  const [open, setOpen] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const [inclCanals, setInclCanals] = useState(true);
  const [inclHourly, setInclHourly] = useState(true);
  const [inclOperators, setInclOperators] = useState(true);
  const [inclRegions, setInclRegions] = useState(true);
  const [inclStatus, setInclStatus] = useState(true);

  const hasOverviewSection = useCallback(
    (key: Types.OverviewExportSectionKey) => props.selectedOverviewSections.has(key),
    [props.selectedOverviewSections],
  );

  const models = useExportPanelModels(
    props.kpi,
    props.canals,
    props.hourly,
    props.statusData,
    props.selectedKpis,
    props.selectedOverviewSections,
    { inclCanals, inclHourly, inclStatus },
    props.reportDate,
    props.fileName,
    props.fetchDailyTrend,
    props.generateStructured,
  );

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return {
    open,
    setOpen,
    exportingXlsx,
    setExportingXlsx,
    exportingPdf,
    setExportingPdf,
    exportingDocx,
    setExportingDocx,
    exportingPptx,
    setExportingPptx,
    panelRef,
    inclCanals,
    setInclCanals,
    inclHourly,
    setInclHourly,
    inclOperators,
    setInclOperators,
    inclRegions,
    setInclRegions,
    inclStatus,
    setInclStatus,
    hasOverviewSection,
    ...models,
  };
}
