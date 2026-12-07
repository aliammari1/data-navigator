"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { exportTelecomDocx } from "../../domain/export-docx";
import { exportTelecomExcel } from "../../domain/export-excel";
import { exportTelecomPdf } from "../../domain/export-pdf";
import { exportTelecomPptx } from "../../domain/export-pptx";
import {
  buildKpiExportRows,
  exportOverviewDatasetFlags,
  exportPanelModels,
} from "../../domain/export-view-model";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import type * as Types from "../../domain/types";

type DeckBrief = Awaited<
  ReturnType<typeof import("../../domain/deck-ai").generateTelecomDeckBrief>
>;

type ExportUiSlice = {
  setOpen: (open: boolean) => void;
  exportingXlsx: boolean;
  setExportingXlsx: (v: boolean) => void;
  exportingPdf: boolean;
  setExportingPdf: (v: boolean) => void;
  exportingDocx: boolean;
  setExportingDocx: (v: boolean) => void;
  exportingPptx: boolean;
  setExportingPptx: (v: boolean) => void;
  inclOperators: boolean;
  inclRegions: boolean;
  hasOverviewSection: (key: Types.OverviewExportSectionKey) => boolean;
  insights: ReturnType<typeof exportPanelModels>["insights"];
  revenueGroups: ReturnType<typeof exportPanelModels>["revenueGroups"];
  datasetFlags: ReturnType<typeof exportOverviewDatasetFlags>;
  kpiRows: () => ReturnType<typeof buildKpiExportRows>;
  getDailyTrendRows: () => Promise<Types.DailyTrendRow[]>;
  getDeckBrief: () => Promise<DeckBrief | null>;
};

export function useExportPanelActions(
  kpi: Types.KPISummary | null,
  canals: Types.CanalSummary[],
  hourly: Types.HourlyRow[],
  operators: Types.OperatorRow[],
  regions: Types.RegionRow[],
  statusData: Types.StatusRow[],
  rawReportDate: string,
  fileName: string,
  ui: ExportUiSlice,
) {
  const activePeriod = useTelecomTimeStore((s) => s.periodRange);
  const reportDate = activePeriod
    ? activePeriod.from === activePeriod.to
      ? activePeriod.from
      : `${activePeriod.from}_${activePeriod.to}`
    : rawReportDate;
  const {
    setOpen,
    exportingXlsx,
    setExportingXlsx,
    exportingPdf,
    setExportingPdf,
    exportingDocx,
    setExportingDocx,
    exportingPptx,
    setExportingPptx,
    inclOperators,
    inclRegions,
    hasOverviewSection,
    insights,
    revenueGroups,
    datasetFlags,
    kpiRows,
    getDailyTrendRows,
    getDeckBrief,
  } = ui;

  const {
    includeCanalDataset,
    includeHourlyDataset,
    includeStatusDataset,
    includeAssistantDataset,
  } = datasetFlags;

  const exportExcel = useCallback(async () => {
    if (!kpi || exportingXlsx) return;
    setExportingXlsx(true);
    setOpen(false);
    try {
      const [deckBrief, dailyTrend] = await Promise.all([getDeckBrief(), getDailyTrendRows()]);
      await exportTelecomExcel({
        kpi,
        kpiRows: kpiRows(),
        reportDate,
        deckBrief,
        insights,
        includeAssistantDataset,
        revenueGroupRows: revenueGroups,
        hasOverviewSection,
        canals,
        includeCanalDataset,
        statusData,
        includeStatusDataset,
        operators,
        inclOperators,
        regions,
        inclRegions,
        hourly,
        includeHourlyDataset,
        dailyTrend,
      });
    } catch (err) {
      console.error("Excel export failed:", err);
      toast.error("Échec de l’export Excel");
    } finally {
      setExportingXlsx(false);
    }
  }, [
    kpi,
    exportingXlsx,
    getDeckBrief,
    getDailyTrendRows,
    kpiRows,
    reportDate,
    insights,
    includeAssistantDataset,
    revenueGroups,
    hasOverviewSection,
    canals,
    includeCanalDataset,
    statusData,
    includeStatusDataset,
    operators,
    inclOperators,
    regions,
    inclRegions,
    hourly,
    includeHourlyDataset,
    setExportingXlsx,
    setOpen,
  ]);

  const exportPDF = useCallback(async () => {
    if (!kpi || exportingPdf) return;
    setExportingPdf(true);
    setOpen(false);
    try {
      const [deckBrief, dailyTrend] = await Promise.all([getDeckBrief(), getDailyTrendRows()]);
      await exportTelecomPdf({
        kpi,
        kpiRows: kpiRows(),
        reportDate,
        fileName,
        deckBrief,
        insights,
        includeAssistantDataset,
        revenueGroupRows: revenueGroups,
        hasOverviewSection,
        canals,
        includeCanalDataset,
        statusData,
        includeStatusDataset,
        operators,
        inclOperators,
        regions,
        inclRegions,
        hourly,
        includeHourlyDataset,
        dailyTrend,
      });
    } catch (err) {
      console.error("PDF export failed:", err);
      toast.error("Échec de l’export PDF");
    } finally {
      setExportingPdf(false);
    }
  }, [
    kpi,
    exportingPdf,
    getDeckBrief,
    getDailyTrendRows,
    kpiRows,
    reportDate,
    fileName,
    insights,
    includeAssistantDataset,
    revenueGroups,
    hasOverviewSection,
    canals,
    includeCanalDataset,
    statusData,
    includeStatusDataset,
    operators,
    inclOperators,
    regions,
    inclRegions,
    hourly,
    includeHourlyDataset,
    setExportingPdf,
    setOpen,
  ]);

  const exportOffice = useCallback(
    async (format: "docx" | "pptx") => {
      if (!kpi) return;
      if (format === "docx" && exportingDocx) return;
      if (format === "pptx" && exportingPptx) return;
      const setExporting = format === "docx" ? setExportingDocx : setExportingPptx;
      setExporting(true);
      setOpen(false);
      try {
        const [deckBrief, dailyTrend] = await Promise.all([getDeckBrief(), getDailyTrendRows()]);
        const options = {
          kpi,
          kpiRows: kpiRows(),
          reportDate,
          fileName,
          deckBrief,
          insights,
          includeAssistantDataset,
          revenueGroupRows: revenueGroups,
          hasOverviewSection,
          canals,
          includeCanalDataset,
          statusData,
          includeStatusDataset,
          operators,
          inclOperators,
          regions,
          inclRegions,
          hourly,
          includeHourlyDataset,
          dailyTrend,
        };
        if (format === "docx") await exportTelecomDocx(options);
        else await exportTelecomPptx(options);
      } catch (err) {
        console.error(`${format.toUpperCase()} export failed:`, err);
        toast.error(`Échec de l’export ${format.toUpperCase()}`);
      } finally {
        setExporting(false);
      }
    },
    [
      kpi,
      exportingDocx,
      exportingPptx,
      getDeckBrief,
      getDailyTrendRows,
      kpiRows,
      reportDate,
      fileName,
      insights,
      includeAssistantDataset,
      revenueGroups,
      hasOverviewSection,
      canals,
      includeCanalDataset,
      statusData,
      includeStatusDataset,
      operators,
      inclOperators,
      regions,
      inclRegions,
      hourly,
      includeHourlyDataset,
      setExportingDocx,
      setExportingPptx,
      setOpen,
    ],
  );

  return { exportExcel, exportPDF, exportOffice };
}
