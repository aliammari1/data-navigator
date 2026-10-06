"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KPI_FIELDS } from "@/features/telecom/constants";
import {
  buildHierarchicalCanalCsv,
  buildKpiCsv,
  CANAL_KEY_HIERARCHY_LEVELS,
} from "@/features/telecom/export/csv";
import { downloadTextFile } from "@/features/telecom/export/download";
import { exportTelecomExcel } from "@/features/telecom/export/excel-export";
import { exportTelecomPdf } from "@/features/telecom/export/pdf-export";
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
  const [_exportingPpt, _setExportingPpt] = useState(false);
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
      "Voucher Convergent": ["voucher_convergent"],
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

  const getDeckBrief = useCallback(async () => {
    if (!kpi) return null;
    return generateTelecomDeckBrief(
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

  const selectedKpiPayload = useMemo(() => {
    if (!(selectedKpis.size > 0 && kpi)) return null;
    const filtered: Partial<Types.KPISummary> = {};
    for (const f of KPI_FIELDS) {
      if (selectedKpis.has(f.key)) (filtered as Record<string, unknown>)[f.key] = kpi[f.key];
    }
    return filtered;
  }, [kpi, selectedKpis]);

  const exportKPICSV = useCallback(() => {
    if (!kpi) return;
    downloadTextFile(buildKpiCsv(kpiRows()), `kpi_${reportDate}.csv`);
    setOpen(false);
  }, [kpi, reportDate, kpiRows]);

  const exportCanalCSV = useCallback(() => {
    if (!(includeCanalDataset && canals.length)) return;
    downloadTextFile(buildHierarchicalCanalCsv(canals), `canal_summary_${reportDate}.csv`);
    setOpen(false);
  }, [canals, reportDate, includeCanalDataset]);

  const exportJSON = useCallback(async () => {
    const payload: Record<string, unknown> = {
      reportDate,
      fileName,
      generatedAt: new Date().toISOString(),
    };
    if (selectedKpiPayload) payload.kpi = selectedKpiPayload;
    const deckBrief = await getDeckBrief();
    if (deckBrief) payload.narrative = deckBrief;
    if (includeAssistantDataset && insights.length) payload.assistant = insights;
    if (hasOverviewSection("revenueGroups") && revenueGroupRows.length)
      payload.revenueGroups = revenueGroupRows;
    if (includeCanalDataset)
      payload.canals = canals.map((c) => {
        const h = CANAL_KEY_HIERARCHY_LEVELS[c.key];
        return {
          categorieProduits: h?.categorie ?? "",
          typeProduits: h?.typeProduit ?? "",
          lignesBeneficiaires: h?.ligneBeneficiaire ?? "",
          produits: h?.produit ?? "",
          canal: c.label,
          total: c.total,
          success: c.success,
          declined: c.declined,
          instance: c.instance,
          refund: c.refund,
          submitted: c.submitted,
          successRate: c.successRate,
          amount: c.amount,
          avgAmount: c.avgAmount,
          share: c.share,
        };
      });
    if (includeHourlyDataset && hourly.length) payload.hourly = hourly;
    if (inclOperators && operators.length) payload.operators = operators;
    if (inclRegions && regions.length) payload.regions = regions;
    if (includeStatusDataset && statusData.length) payload.statuses = statusData;
    const dailyTrend = await getDailyTrendRows();
    if (dailyTrend.length) payload.dailyTrend = dailyTrend;
    downloadTextFile(
      JSON.stringify(payload, null, 2),
      `telecom_report_${reportDate}.json`,
      "application/json",
    );
    setOpen(false);
  }, [
    canals,
    hourly,
    operators,
    regions,
    statusData,
    reportDate,
    fileName,
    selectedKpiPayload,
    getDeckBrief,
    includeAssistantDataset,
    includeCanalDataset,
    includeHourlyDataset,
    includeStatusDataset,
    insights,
    revenueGroupRows,
    hasOverviewSection,
    getDailyTrendRows,
    inclOperators,
    inclRegions,
  ]);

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

  const selectedKpiCount = KPI_FIELDS.filter((f) => selectedKpis.has(f.key)).length;
  const selectedOverviewCount = selectedOverviewSections.size;

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/15 border border-primary/30 text-primary rounded-xl text-xs font-medium transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        Exporter
        <ChevronDown className={cn("w-3 h-3 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-80 rounded-2xl border border-border bg-card shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <span className="text-sm font-semibold text-foreground">Exporter le rapport</span>
            <button
              type="button"
              aria-label="Fermer le menu d'exportation"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <XCircle className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* KPI selection summary */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-foreground">KPIs sélectionnés</span>
                <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                  {selectedKpiCount} / {KPI_FIELDS.length}
                </span>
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
                <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                  {selectedOverviewCount} / 9
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Les checkboxes sur les widgets de la vue d&apos;ensemble contrôlent les sections
                incluses dans JSON, Excel, PDF et CSV Canaux.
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
                <button
                  type="button"
                  onClick={exportCanalCSV}
                  disabled={!(includeCanalDataset && canals.length)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-700 dark:bg-emerald-600/15 dark:hover:bg-emerald-600/25 dark:border-emerald-500/25 dark:text-emerald-300 rounded-xl text-xs font-medium transition-colors disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> CSV Canaux
                </button>
                <button
                  type="button"
                  onClick={exportKPICSV}
                  disabled={!kpi || selectedKpiCount === 0}
                  className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 dark:bg-blue-600/15 dark:hover:bg-blue-600/25 dark:border-blue-500/25 dark:text-blue-300 rounded-xl text-xs font-medium transition-colors disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> CSV KPIs
                </button>
                <button
                  type="button"
                  onClick={exportJSON}
                  disabled={!kpi}
                  className="flex items-center gap-1.5 px-3 py-2 bg-violet-50 hover:bg-violet-100 border border-violet-300 text-violet-700 dark:bg-violet-600/15 dark:hover:bg-violet-600/25 dark:border-violet-500/25 dark:text-violet-300 rounded-xl text-xs font-medium transition-colors disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> JSON
                </button>
                <button
                  type="button"
                  onClick={exportExcel}
                  disabled={!kpi || exportingXlsx}
                  className="flex items-center gap-1.5 px-3 py-2 bg-green-700/15 hover:bg-green-700/25 border border-green-600/25 text-green-700 dark:text-green-300 rounded-xl text-xs font-medium transition-colors disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  {exportingXlsx ? "…" : "Excel"}
                </button>
                <button
                  type="button"
                  onClick={exportPDF}
                  disabled={!kpi || exportingPdf}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 dark:bg-rose-600/15 dark:hover:bg-rose-600/25 dark:border-rose-500/25 dark:text-rose-300 rounded-xl text-xs font-medium transition-colors disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {exportingPdf ? "PDF…" : "PDF"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
