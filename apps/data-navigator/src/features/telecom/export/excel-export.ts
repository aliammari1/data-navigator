/**
 * Excel (.xlsx) report generation for the Telecom Dashboard.
 *
 * Builds an 8-sheet Excel workbook with KPI summaries, AI executive briefs,
 * canal breakdowns, operators, regions, hourly patterns, and daily trends.
 * Saves via platform bridge (`saveBytes`).
 */

import {
  brandingColor,
  brandingLogo,
  fitBrandingLogo,
  getExportBranding,
} from "@/core/branding/export-branding";
import { captureTelecomExport } from "@/features/desktop/lib/editable-export";
import { CANAL_KEY_HIERARCHY_LEVELS } from "@/features/telecom/export/csv";
import type { TelecomDeckBrief } from "@/features/telecom/lib/deck-ai";
import type * as Types from "@/features/telecom/types";
import type { AIInsight, OverviewExportSectionKey } from "@/features/telecom/types";
import { saveBytes } from "@/platform/viz";

export interface TelecomExcelExportOptions {
  download?: boolean;
  kpi: Types.KPISummary | null;
  kpiRows: [string, string | number][];
  reportDate: string;
  deckBrief: { brief: TelecomDeckBrief; source: "ai" | "local" } | null;
  insights: AIInsight[];
  includeAssistantDataset: boolean;
  revenueGroupRows: Array<{
    group: string;
    total: number;
    success: number;
    amount: number;
    successRate: number;
  }>;
  hasOverviewSection: (key: OverviewExportSectionKey) => boolean;
  canals: Types.CanalSummary[];
  includeCanalDataset: boolean;
  statusData: Types.StatusRow[];
  includeStatusDataset: boolean;
  operators: Types.OperatorRow[];
  inclOperators: boolean;
  regions: Types.RegionRow[];
  inclRegions: boolean;
  hourly: Types.HourlyRow[];
  includeHourlyDataset: boolean;
  dailyTrend: Types.DailyTrendRow[];
}

export async function exportTelecomExcel(
  options: TelecomExcelExportOptions,
): Promise<ArrayBuffer | undefined> {
  const {
    kpi,
    kpiRows,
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
  } = options;

  if (!kpi) return;

  const branding = await getExportBranding();
  const accent = brandingColor(branding, "1E293B");
  const logo = brandingLogo(branding);

  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = branding?.companyName?.trim() || "Tableau de Bord Télécom";
  wb.company = branding?.companyName?.trim() || "Data Navigator";
  wb.title = `Rapport Télécom — ${reportDate}`;
  wb.created = new Date();

  // Sheet 1: KPI Summary (respects selection)
  const kpiSheet = wb.addWorksheet("KPIs");
  kpiSheet.columns = [
    { header: "Métrique", key: "metric", width: 36 },
    { header: "Valeur", key: "value", width: 22 },
  ];
  kpiSheet.getRow(1).font = { bold: true };
  kpiSheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4F46E5" },
  };
  kpiSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  for (const [metric, value] of kpiRows) kpiSheet.addRow({ metric, value });
  if (logo) {
    const size = await fitBrandingLogo(logo.dataUri, 160, 80);
    const imageId = wb.addImage({
      base64: logo.dataUri,
      extension: logo.type === "jpg" ? "jpeg" : "png",
    });
    kpiSheet.addImage(imageId, {
      tl: { col: 3, row: 0 },
      ext: size,
    });
  }

  if (deckBrief) {
    const narrativeSheet = wb.addWorksheet("Narrative");
    narrativeSheet.columns = [
      { header: "Section", key: "section", width: 22 },
      { header: "Contenu", key: "content", width: 110 },
    ];
    const hdr = narrativeSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: {
        argb: deckBrief.source === "ai" ? "FFFF7A1A" : "FF0F766E",
      },
    };
    narrativeSheet.addRow({
      section: deckBrief.source === "ai" ? "Brief IA" : "Brief local",
      content: deckBrief.brief.executiveSummary,
    });
    for (const finding of deckBrief.brief.keyFindings) {
      narrativeSheet.addRow({
        section: `${finding.risk.toUpperCase()} · ${finding.title}`,
        content: `${finding.summary}\n${finding.bullets.join("\n")}`,
      });
    }
    narrativeSheet.addRow({
      section: "Actions",
      content: deckBrief.brief.recommendedActions.join("\n"),
    });
    narrativeSheet.addRow({
      section: "Speaker notes",
      content: deckBrief.brief.speakerNotes.join("\n"),
    });
  }

  if (includeAssistantDataset && insights.length) {
    const aiSheet = wb.addWorksheet("Assistant");
    aiSheet.columns = [
      { header: "Sévérité", key: "severity", width: 16 },
      { header: "Titre", key: "title", width: 36 },
      { header: "Contrôle", key: "body", width: 72 },
      { header: "Métrique", key: "metric", width: 20 },
    ];
    const hdr = aiSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4F46E5" },
    };
    for (const insight of insights) aiSheet.addRow(insight);
  }

  if (hasOverviewSection("revenueGroups") && revenueGroupRows.length) {
    const groupSheet = wb.addWorksheet("Groupes");
    groupSheet.columns = [
      { header: "Groupe", key: "group", width: 28 },
      { header: "Total", key: "total", width: 12 },
      { header: "Réussie", key: "success", width: 12 },
      { header: "Montant (TND)", key: "amount", width: 16 },
      { header: "Taux (%)", key: "successRate", width: 12 },
    ];
    const hdr = groupSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F766E" },
    };
    for (const group of revenueGroupRows)
      groupSheet.addRow({
        ...group,
        amount: Number(group.amount.toFixed(3)),
        successRate: Number(group.successRate.toFixed(2)),
      });
  }

  // Sheet 2: Canaux
  if (includeCanalDataset && canals.length) {
    const canalSheet = wb.addWorksheet("Canaux");
    canalSheet.columns = [
      { header: "Catégorie de produits", key: "categorie", width: 22 },
      { header: "Type de produits", key: "typeProduit", width: 20 },
      { header: "Lignes bénéficiaires", key: "ligneBeneficiaire", width: 22 },
      { header: "Produits", key: "produit", width: 28 },
      { header: "Canal", key: "label", width: 28 },
      { header: "Total", key: "total", width: 12 },
      { header: "Réussie", key: "success", width: 12 },
      { header: "Échec", key: "declined", width: 12 },
      { header: "Instance", key: "instance", width: 12 },
      { header: "Annulation", key: "refund", width: 12 },
      { header: "Annulation suite génération", key: "annulationGeneration", width: 30 },
      { header: "Annulation suite Redemption", key: "annulationRedemption", width: 30 },
      { header: "Confirmé", key: "submitted", width: 12 },
      { header: "Taux (%)", key: "rate", width: 12 },
      { header: "Montant (TND)", key: "amount", width: 16 },
      { header: "Moy. (TND)", key: "avg", width: 14 },
      { header: "Part (%)", key: "share", width: 10 },
    ];
    const hdr = canalSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF059669" },
    };
    for (const c of canals) {
      const h = CANAL_KEY_HIERARCHY_LEVELS[c.key] ?? {
        categorie: "Autre",
        typeProduit: "Autre",
        ligneBeneficiaire: "Autre",
        produit: "Autre",
      };
      const row = canalSheet.addRow({
        categorie: h.categorie,
        typeProduit: h.typeProduit,
        ligneBeneficiaire: h.ligneBeneficiaire,
        produit: h.produit,
        label: c.label,
        total: c.total,
        success: c.success,
        declined: c.declined,
        instance: c.instance,
        refund: c.refund,
        annulationGeneration:
          c.key === "voucher_for_payment" ? (c.annulationGeneration ?? 0) : undefined,
        annulationRedemption:
          c.key === "voucher_for_payment" ? (c.annulationRedemption ?? 0) : undefined,
        submitted: c.submitted,
        rate: Number(c.successRate.toFixed(2)),
        amount: Number(c.amount.toFixed(3)),
        avg: Number(c.avgAmount.toFixed(3)),
        share: Number(c.share.toFixed(2)),
      });
      if (c.successRate < 80) {
        row.getCell("rate").fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFF4444" },
        };
        row.getCell("rate").font = {
          color: { argb: "FFFFFFFF" },
          bold: true,
        };
      } else if (c.successRate >= 95) {
        row.getCell("rate").fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF22C55E" },
        };
        row.getCell("rate").font = {
          color: { argb: "FFFFFFFF" },
          bold: true,
        };
      }
    }
  }

  // Sheet 3: Statuts
  if (includeStatusDataset && statusData.length) {
    const statusSheet = wb.addWorksheet("Statuts");
    statusSheet.columns = [
      { header: "Statut", key: "status", width: 20 },
      { header: "Occurrences", key: "count", width: 14 },
      { header: "Montant (TND)", key: "amount", width: 16 },
      { header: "Part (%)", key: "share", width: 12 },
    ];
    const hdr = statusSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF7C3AED" },
    };
    const totalTx = statusData.reduce((s, r) => s + r.count, 0);
    for (const s of statusData)
      statusSheet.addRow({
        status: s.status,
        count: s.count,
        amount: Number(s.amount.toFixed(3)),
        share: Number(((s.count / totalTx) * 100).toFixed(2)),
      });
  }

  // Sheet 5: Opérateurs
  if (inclOperators && operators.length) {
    const opSheet = wb.addWorksheet("Opérateurs");
    opSheet.columns = [
      { header: "Opérateur", key: "operator", width: 20 },
      { header: "Type de compte", key: "accountType", width: 18 },
      { header: "Total", key: "total", width: 12 },
      { header: "Réussie", key: "success", width: 12 },
      { header: "Taux (%)", key: "rate", width: 12 },
      { header: "Montant (TND)", key: "amount", width: 16 },
    ];
    const hdr = opSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0284C7" },
    };
    for (const o of operators)
      opSheet.addRow({
        operator: o.operator,
        accountType: o.accountType,
        total: o.total,
        success: o.success,
        rate: Number(o.successRate.toFixed(2)),
        amount: Number(o.amount.toFixed(3)),
      });
  }

  // Sheet 6: Régions
  if (inclRegions && regions.length) {
    const regSheet = wb.addWorksheet("Régions");
    regSheet.columns = [
      { header: "Région", key: "region", width: 24 },
      { header: "Total", key: "total", width: 12 },
      { header: "Réussie", key: "success", width: 12 },
      { header: "Taux (%)", key: "rate", width: 12 },
      { header: "Montant (TND)", key: "amount", width: 16 },
    ];
    const hdr = regSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0891B2" },
    };
    for (const r of regions)
      regSheet.addRow({
        region: r.region,
        total: r.total,
        success: r.success,
        rate: r.total > 0 ? Number(((r.success / r.total) * 100).toFixed(2)) : 0,
        amount: Number(r.amount.toFixed(3)),
      });
  }

  // Sheet 7: Horaire
  if (includeHourlyDataset && hourly.length) {
    const hSheet = wb.addWorksheet("Horaire");
    hSheet.columns = [
      { header: "Heure", key: "hour", width: 10 },
      { header: "Total", key: "total", width: 12 },
      { header: "Réussie", key: "success", width: 12 },
      { header: "Échec", key: "declined", width: 12 },
      { header: "Montant (TND)", key: "amount", width: 16 },
      { header: "Taux (%)", key: "rate", width: 12 },
    ];
    const hdr = hSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F766E" },
    };
    for (const h of hourly)
      hSheet.addRow({
        hour: `${String(h.hour).padStart(2, "0")}:00`,
        total: h.total,
        success: h.success,
        declined: h.declined,
        amount: Number(h.amount.toFixed(3)),
        rate: h.total > 0 ? Number(((h.success / h.total) * 100).toFixed(2)) : 0,
      });
  }

  if (dailyTrend.length) {
    const dtSheet = wb.addWorksheet("Daily Trend");
    dtSheet.columns = [
      { header: "Jour", key: "day", width: 16 },
      { header: "Total", key: "total", width: 12 },
      { header: "Réussie", key: "success", width: 12 },
      { header: "Échec", key: "declined", width: 12 },
      { header: "Montant (TND)", key: "amount", width: 16 },
    ];
    const hdr = dtSheet.getRow(1);
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF7C3AED" },
    };
    for (const row of dailyTrend)
      dtSheet.addRow({
        ...row,
        amount: Number(row.amount.toFixed(3)),
      });
  }

  // ── Apply Professional Styling across All Worksheets ──
  const HEADER_FILL = `FF${accent}`;
  const ZEBRA_FILL = "FFF8FAFC"; // Slate-50
  const BORDER_COLOR = "FFE2E8F0"; // Slate-200

  for (const sheet of wb.worksheets) {
    if (branding?.footerText?.trim()) {
      sheet.headerFooter.oddFooter = `&L${branding.footerText.trim().replaceAll("&", "&&")}&RPage &P / &N`;
    }
    sheet.views = [{ state: "frozen", ySplit: 1, showGridLines: true }];

    // Header formatting
    const headerRow = sheet.getRow(1);
    headerRow.height = 25;
    headerRow.font = { name: "Segoe UI", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };

    // Row-by-row styling
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.height = 20;
      const isZebra = rowNumber % 2 === 1;

      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        // Shading: preserve custom alert fills, otherwise apply subtle zebra
        const hasCustomFill =
          cell.fill &&
          cell.fill.type === "pattern" &&
          "fgColor" in cell.fill &&
          cell.fill.fgColor?.argb !== "FF059669" &&
          cell.fill.fgColor?.argb !== "FF4F46E5";

        if (!hasCustomFill && isZebra) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: ZEBRA_FILL },
          };
        }

        if (!cell.font) {
          cell.font = { name: "Segoe UI", size: 9.5, color: { argb: "FF0F172A" } };
        }

        // Professional thin dividers
        cell.border = {
          top: { style: "thin", color: { argb: BORDER_COLOR } },
          bottom: { style: "thin", color: { argb: BORDER_COLOR } },
          left: { style: "thin", color: { argb: BORDER_COLOR } },
          right: { style: "thin", color: { argb: BORDER_COLOR } },
        };

        // Number formatting & alignments
        const col = sheet.getColumn(colNumber);
        const colKey = col.key?.toLowerCase() ?? "";
        const val = cell.value;

        if (typeof val === "number") {
          cell.alignment = { vertical: "middle", horizontal: "right" };
          if (
            colKey.includes("rate") ||
            colKey.includes("share") ||
            colKey.includes("taux") ||
            colKey.includes("part")
          ) {
            cell.numFmt = '0.0" %"';
          } else if (
            colKey.includes("amount") ||
            colKey.includes("montant") ||
            colKey.includes("avg") ||
            colKey.includes("moy")
          ) {
            cell.numFmt = '#,##0.000 "TND"';
          } else {
            cell.numFmt = "#,##0";
          }
        } else {
          cell.alignment = {
            vertical: "middle",
            horizontal: colNumber === 1 ? "left" : "left",
          };
        }
      });
    });

    // Auto-fit column widths with padding
    sheet.columns.forEach((col) => {
      let maxLen = col.header ? String(col.header).length : 10;
      col.eachCell?.({ includeEmpty: false }, (cell) => {
        const len = cell.value ? String(cell.value).length : 0;
        if (len > maxLen) maxLen = len;
      });
      col.width = Math.min(65, Math.max(col.width || 12, maxLen + 4));
    });
  }

  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  if (options.download === false) return buffer;
  await saveBytes(
    buffer,
    `telecom_report_${reportDate}.xlsx`,
    "xlsx",
    captureTelecomExport({
      ...options,
      fileName: `telecom_report_${reportDate}.xlsx`,
    }),
  );
}
