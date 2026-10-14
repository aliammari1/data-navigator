"use client";

import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Presentation,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KPI_FIELDS } from "@/features/telecom/constants";
import { exportTelecomDocx } from "@/features/telecom/export/docx-export";
import { exportTelecomExcel } from "@/features/telecom/export/excel-export";
import { exportTelecomPdf } from "@/features/telecom/export/pdf-export";
import { exportTelecomPptx } from "@/features/telecom/export/pptx-export";
import { generateTelecomDeckBrief } from "@/features/telecom/lib/deck-ai";
import { computeAIInsights } from "@/features/telecom/lib/insights";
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
  const [open, setOpen] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Offline AI provider (llamacpp grammar-constrained JSON by default). Bound
  // into the deck brief generator so the LLM lane routes through the unified
  // provider registry — no direct web-llm / agent-canvas dependency.
  const ai = useAI();

  // Section toggles — which datasets to include in the export
  const [inclCanals, setInclCanals] = useState(true);
  const [inclHourly, setInclHourly] = useState(true);
  const [inclOperators, setInclOperators] = useState(true);
  const [inclRegions, setInclRegions] = useState(true);
  const [inclStatus, setInclStatus] = useState(true);

  const hasOverviewSection = useCallback(
    (key: Types.OverviewExportSectionKey) => selectedOverviewSections.has(key),
    [selectedOverviewSections],
  );

  const includeCanalDataset =
    inclCanals &&
    (hasOverviewSection("revenueGroups") ||
      hasOverviewSection("canalShare") ||
      hasOverviewSection("canalAmount") ||
      hasOverviewSection("successRate") ||
      hasOverviewSection("canalTable"));
  const includeHourlyDataset = inclHourly && hasOverviewSection("hourly");
  const includeStatusDataset = inclStatus && hasOverviewSection("status");
  const includeAssistantDataset = hasOverviewSection("assistant");
  const includeDailyTrendDataset = hasOverviewSection("dailyTrend");

  const insights = useMemo(
    () => (kpi ? computeAIInsights(kpi, canals, hourly, statusData).slice(0, 6) : []),
    [kpi, canals, hourly, statusData],
  );

  const revenueGroupRows = useMemo(() => {
    const groups: Record<string, Types.CanalKey[]> = {
      "Bill Payment": ["bill_payment"],
      Recharge: [
        "voice_fixed_ttcash",
        "voice_fixed_voucher",
        "voice_mobile_ttcash",
        "voice_mobile_voucher",
        "data_sabba",
        "data_evoucher",
      ],
      "Voucher For Payment": ["voucher_for_payment"],
      "Credit Transfer": ["credit_transfer"],
      "Voucher Convergent Management": ["voucher_convergent"],
    };

    return Object.entries(groups).map(([group, keys]) => {
      const matching = canals.filter((c) => keys.includes(c.key));
      const total = matching.reduce((sum, c) => sum + c.total, 0);
      const success = matching.reduce((sum, c) => sum + c.success, 0);
      const amount = matching.reduce((sum, c) => sum + c.amount, 0);
      return {
        group,
        total,
        success,
        amount,
        successRate: total > 0 ? (success / total) * 100 : 0,
      };
    });
  }, [canals]);

  const getDailyTrendRows = useCallback(async () => {
    if (!(includeDailyTrendDataset && fetchDailyTrend)) return [];
    try {
      return await fetchDailyTrend();
    } catch (err) {
      console.error("Daily trend export failed:", err);
      return [];
    }
  }, [fetchDailyTrend, includeDailyTrendDataset]);

  /** Filtered KPI rows based on user selection */
  const kpiRows = useCallback((): [string, string | number][] => {
    if (!kpi) return [];
    return KPI_FIELDS.filter((f) => selectedKpis.has(f.key)).map((f) => {
      const raw = kpi[f.key];
      return [f.label, f.fmt ? f.fmt(raw as number) : String(raw)];
    });
  }, [kpi, selectedKpis]);

  const briefCacheRef = useRef<Promise<{ brief: any; source: "ai" | "local" } | null> | null>(null);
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
        revenueGroups: revenueGroupRows,
        selectedKpis: kpiRows().map(([label, value]) => ({ label, value })),
      },
      // Route the deck narrative through the offline provider registry. If no
      // provider is ready the generator falls back to the deterministic brief.
      ai.generateStructured,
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
    revenueGroupRows,
    kpiRows,
    ai.generateStructured,
  ]);

  // Close on outside click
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
        revenueGroupRows,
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
    revenueGroupRows,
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
        revenueGroupRows,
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
    revenueGroupRows,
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
          revenueGroupRows,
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
      revenueGroupRows,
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
    ],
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
