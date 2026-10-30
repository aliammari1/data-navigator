"use client";

import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Presentation,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KPI_FIELDS } from "@/features/telecom/constants";
import { useExportPanelActions } from "@/features/telecom/hooks/use-export-panel-actions";
import { useExportPanelUi } from "@/features/telecom/hooks/use-export-panel-ui";
import type * as Types from "@/features/telecom/types";
import { useAI } from "@/platform/ai/provider";
import { cn } from "@/shared/utils";

export function ExportPanel({
  kpi,
  canals,
  reportDate,
  fileName = "",
  hourly = [],
  operators = [],
  regions = [],
  statusData = [],
  selectedKpis,
  selectedOverviewSections,
  fetchDailyTrend,
}: {
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  reportDate: string;
  fileName?: string;
  hourly?: Types.HourlyRow[];
  operators?: Types.OperatorRow[];
  regions?: Types.RegionRow[];
  statusData?: Types.StatusRow[];
  selectedKpis: Set<keyof Types.KPISummary>;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  fetchDailyTrend?: () => Promise<Types.DailyTrendRow[]>;
}) {
  const ai = useAI();

  const {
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
    insights,
    revenueGroups,
    datasetFlags,
    kpiRows,
    getDailyTrendRows,
    getDeckBrief,
  } = useExportPanelUi({
    kpi,
    canals,
    hourly,
    statusData,
    selectedKpis,
    selectedOverviewSections,
    reportDate,
    fileName,
    fetchDailyTrend,
    generateStructured: ai.generateStructured,
  });

  const { exportExcel, exportPDF, exportOffice } = useExportPanelActions(
    kpi,
    canals,
    hourly,
    operators,
    regions,
    statusData,
    reportDate,
    fileName,
    {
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
    },
  );

  const selectedKpiCount = KPI_FIELDS.filter((f) => selectedKpis.has(f.key)).length;
  const selectedOverviewCount = selectedOverviewSections.size;

  return (
    <div className="relative" ref={panelRef}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen((v) => !v)}
        className="h-8 gap-1.5 border-primary/30 text-primary hover:bg-primary/10 rounded-xl text-xs font-medium"
      >
        <Download className="w-3.5 h-3.5" />
        Exporter
        <ChevronDown className={cn("w-3 h-3 transition-transform", open && "rotate-180")} />
      </Button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-80 rounded-2xl border border-border bg-card shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <span className="text-sm font-semibold text-foreground">Exporter le rapport</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fermer le menu d'exportation"
              onClick={() => setOpen(false)}
              className="h-6 w-6 text-muted-foreground hover:text-foreground"
            >
              <XCircle className="w-4 h-4" />
            </Button>
          </div>

          <div className="p-4 space-y-4">
            {/* KPI selection summary */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-foreground">KPIs sélectionnés</span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                  {selectedKpiCount} / {KPI_FIELDS.length}
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Cochez / décochez les cartes KPI dans la vue <strong>Vue d&apos;ensemble</strong>{" "}
                pour sélectionner les métriques à exporter.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-foreground">
                  Widgets Vue d&apos;ensemble
                </span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                  {selectedOverviewCount} / 9
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Les cases des widgets déterminent les sections incluses dans PDF, Excel, DOCX et
                PPTX.
              </p>
            </div>

            {/* Data sections */}
            <div>
              <span className="text-xs font-semibold text-foreground block mb-2">
                Données à inclure
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {
                    label: "Canaux",
                    count: canals.length,
                    val: inclCanals,
                    set: setInclCanals,
                  },
                  {
                    label: "Statuts",
                    count: statusData.length,
                    val: inclStatus,
                    set: setInclStatus,
                  },
                  {
                    label: "Opérateurs",
                    count: operators.length,
                    val: inclOperators,
                    set: setInclOperators,
                  },
                  {
                    label: "Régions",
                    count: regions.length,
                    val: inclRegions,
                    set: setInclRegions,
                  },
                  {
                    label: "Horaire",
                    count: hourly.length,
                    val: inclHourly,
                    set: setInclHourly,
                  },
                ].map(({ label, count, val, set }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => set((v) => !v)}
                    disabled={count === 0}
                    className={cn(
                      "flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors text-left",
                      val && count > 0
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "border-border bg-muted/40 text-muted-foreground",
                      count === 0 && "opacity-40 cursor-not-allowed",
                    )}
                  >
                    <span
                      className={cn(
                        "w-3.5 h-3.5 rounded flex items-center justify-center border flex-none",
                        val && count > 0
                          ? "bg-primary border-primary"
                          : "border-border bg-background",
                      )}
                    >
                      {val && count > 0 && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 10 10"
                          className="w-2.5 h-2.5 text-white"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <polyline points="1.5,5 4,7.5 8.5,2.5" />
                        </svg>
                      )}
                    </span>
                    <span className="flex-1 font-medium">{label}</span>
                    {count > 0 && (
                      <span className="text-[10px] font-medium tabular-nums">{count}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Format buttons */}
            <div>
              <span className="text-xs font-semibold text-foreground block mb-2">Format</span>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={exportExcel}
                  disabled={!kpi || exportingXlsx}
                  className="h-10 justify-start gap-2 px-3 text-xs font-medium"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  {exportingXlsx ? "Excel…" : "Excel"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={exportPDF}
                  disabled={!kpi || exportingPdf}
                  className="h-10 justify-start gap-2 px-3 text-xs font-medium"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {exportingPdf ? "PDF…" : "PDF"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => exportOffice("docx")}
                  disabled={!kpi || exportingDocx}
                  className="h-10 justify-start gap-2 px-3 text-xs font-medium"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {exportingDocx ? "DOCX…" : "DOCX"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => exportOffice("pptx")}
                  disabled={!kpi || exportingPptx}
                  className="h-10 justify-start gap-2 px-3 text-xs font-medium"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  {exportingPptx ? "PPTX…" : "PPTX"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
