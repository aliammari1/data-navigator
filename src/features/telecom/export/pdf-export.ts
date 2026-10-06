/**
 * PDF report generation for the Telecom Dashboard.
 *
 * Uses jsPDF and jspdf-autotable to construct a multi-page A4 PDF report with
 * executive summaries, KPI metrics, canal breakdowns, operators, regions,
 * and hourly activity. Staged to the virtual desktop and saved via platform bridge.
 */

import { toast } from "sonner";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import type { TelecomDeckBrief } from "@/features/telecom/lib/deck-ai";
import { fmtN } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import type { AIInsight, OverviewExportSectionKey } from "@/features/telecom/types";
import { saveBytes } from "@/platform/viz";

function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType = "application/pdf"): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export interface TelecomPdfExportOptions {
  kpi: Types.KPISummary | null;
  kpiRows: [string, string | number][];
  reportDate: string;
  fileName: string;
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

export async function exportTelecomPdf(options: TelecomPdfExportOptions): Promise<void> {
  const {
    kpi,
    kpiRows,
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
  } = options;

  if (!kpi) return;

  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;

  // jspdf-autotable v5 writes doc.lastAutoTable at runtime but omits it
  // from its typings; centralize the read instead of casting per table.
  const autotableEndY = (fallback: number): number =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? fallback;

  // ── Header ──────────────────────────────────────────────────────────────
  doc.setFillColor(79, 70, 229); // indigo-600
  doc.rect(0, 0, pageW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("Rapport Télécom Journalier", margin, 14);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const dateLabel = reportDate ? `Date : ${reportDate}` : "";
  const fileLabel = fileName ? `  |  Fichier : ${fileName}` : "";
  doc.text(
    `${dateLabel}${fileLabel}  |  Généré le ${new Date().toLocaleString("fr-TN")}`,
    margin,
    19.5,
  );
  doc.setTextColor(0, 0, 0);

  let y = 30;

  // ── KPIs table ──────────────────────────────────────────────────────────
  if (kpiRows.length > 0) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Indicateurs Clés (KPIs)", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Métrique", "Valeur"]],
      body: kpiRows.map(([k, v]) => [k, String(v)]),
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 8,
      },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: [245, 243, 255] },
      margin: { left: margin, right: margin },
      tableWidth: "auto",
      columnStyles: {
        0: { cellWidth: 90 },
        1: { cellWidth: 60, halign: "right" },
      },
    });
    y = autotableEndY(y) + 8;
  }

  if (deckBrief) {
    if (y > 225) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(
      deckBrief.source === "ai" ? "Synthèse exécutive IA" : "Synthèse exécutive locale",
      margin,
      y,
    );
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Section", "Analyse"]],
      body: [
        ["Résumé", deckBrief.brief.executiveSummary],
        ...deckBrief.brief.keyFindings
          .slice(0, 5)
          .map((finding) => [
            `${finding.risk.toUpperCase()} · ${finding.title}`,
            `${finding.summary}\n${finding.bullets.join("\n")}`,
          ]),
        ["Actions", deckBrief.brief.recommendedActions.join("\n")],
      ],
      headStyles: {
        fillColor: deckBrief.source === "ai" ? [255, 122, 26] : [15, 118, 110],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7, cellPadding: 2 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: margin, right: margin },
      columnStyles: { 0: { cellWidth: 34 }, 1: { cellWidth: 138 } },
    });
    y = autotableEndY(y) + 8;
  }

  if (includeAssistantDataset && insights.length) {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Assistant métier", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Sévérité", "Titre", "Contrôle"]],
      body: insights.map((insight) => [insight.severity, insight.title, insight.body]),
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [245, 243, 255] },
      margin: { left: margin, right: margin },
      columnStyles: { 2: { cellWidth: 86 } },
    });
    y = autotableEndY(y) + 8;
  }

  if (hasOverviewSection("revenueGroups") && revenueGroupRows.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Groupes Métier", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Groupe", "Total", "Réussies", "Montant TND", "Taux %"]],
      body: revenueGroupRows.map((group) => [
        group.group,
        fmtN(group.total),
        fmtN(group.success),
        group.amount.toFixed(3),
        group.successRate.toFixed(1),
      ]),
      headStyles: {
        fillColor: [15, 118, 110],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [240, 253, 250] },
      margin: { left: margin, right: margin },
    });
    y = autotableEndY(y) + 8;
  }

  // ── Canaux table ────────────────────────────────────────────────────────
  if (includeCanalDataset && canals.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Performance par Canal", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Canal", "Total", "Réussies", "Échecs", "Taux %", "Montant TND", "Part %"]],
      body: canals.map((c) => [
        c.label,
        fmtN(c.total),
        fmtN(c.success),
        fmtN(c.declined),
        c.successRate.toFixed(1),
        c.amount.toFixed(3),
        c.share.toFixed(1),
      ]),
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [236, 253, 245] },
      margin: { left: margin, right: margin },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 4) {
          const rate = parseFloat(String(data.cell.raw));
          if (rate < 80) {
            data.cell.styles.fillColor = [254, 202, 202];
            data.cell.styles.textColor = [185, 28, 28];
          } else if (rate >= 95) {
            data.cell.styles.fillColor = [187, 247, 208];
            data.cell.styles.textColor = [21, 128, 61];
          }
        }
      },
    });
    y = autotableEndY(y) + 8;
  }

  // ── Statuts table ───────────────────────────────────────────────────────
  if (includeStatusDataset && statusData.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Répartition par Statut", margin, y);
    y += 2;
    const totalTx = statusData.reduce((s, r) => s + r.count, 0);
    autoTable(doc, {
      startY: y,
      head: [["Statut", "Occurrences", "Montant TND", "Part %"]],
      body: statusData.map((s) => [
        s.status,
        fmtN(s.count),
        s.amount.toFixed(3),
        ((s.count / totalTx) * 100).toFixed(1),
      ]),
      headStyles: {
        fillColor: [124, 58, 237],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 8,
      },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: [245, 243, 255] },
      margin: { left: margin, right: margin },
    });
    y = autotableEndY(y) + 8;
  }

  // ── Opérateurs table ────────────────────────────────────────────────────
  if (inclOperators && operators.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Comptes / Opérateurs", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Compte", "Type", "Total", "Réussie", "Taux %", "Montant TND"]],
      body: operators.map((o) => [
        o.operator,
        o.accountType,
        fmtN(o.total),
        fmtN(o.success),
        o.successRate.toFixed(1),
        o.amount.toFixed(3),
      ]),
      headStyles: {
        fillColor: [2, 132, 199],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [240, 249, 255] },
      margin: { left: margin, right: margin },
    });
    y = autotableEndY(y) + 8;
  }

  // ── Régions table ────────────────────────────────────────────────────────
  if (inclRegions && regions.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Répartition Régionale", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Région", "Total", "Réussies", "Taux %", "Montant TND"]],
      body: regions.map((r) => [
        r.region,
        fmtN(r.total),
        fmtN(r.success),
        r.total > 0 ? ((r.success / r.total) * 100).toFixed(1) : "0.0",
        r.amount.toFixed(3),
      ]),
      headStyles: {
        fillColor: [8, 145, 178],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [236, 254, 255] },
      margin: { left: margin, right: margin },
    });
    y = autotableEndY(y) + 8;
  }

  // ── Horaire table ────────────────────────────────────────────────────────
  if (includeHourlyDataset && hourly.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Activité Horaire", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Heure", "Total", "Réussies", "Échecs", "Taux %", "Montant TND"]],
      body: hourly.map((h) => [
        `${String(h.hour).padStart(2, "0")}:00`,
        fmtN(h.total),
        fmtN(h.success),
        fmtN(h.declined),
        h.total > 0 ? ((h.success / h.total) * 100).toFixed(1) : "0.0",
        h.amount.toFixed(3),
      ]),
      headStyles: {
        fillColor: [15, 118, 110],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [240, 253, 250] },
      margin: { left: margin, right: margin },
    });
  }

  if (dailyTrend.length) {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Daily Trend", margin, y);
    y += 2;
    autoTable(doc, {
      startY: y,
      head: [["Jour", "Total", "Réussies", "Échecs", "Montant TND"]],
      body: dailyTrend.map((row) => [
        row.day,
        fmtN(row.total),
        fmtN(row.success),
        fmtN(row.declined),
        row.amount.toFixed(3),
      ]),
      headStyles: {
        fillColor: [124, 58, 237],
        textColor: 255,
        fontStyle: "bold",
        fontSize: 7,
      },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [245, 243, 255] },
      margin: { left: margin, right: margin },
    });
  }

  // ── Footer ───────────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text(
      `Page ${i} / ${pages}  —  Tableau de Bord Télécom`,
      margin,
      doc.internal.pageSize.getHeight() - 6,
    );
  }

  const pdfBytes = doc.output("arraybuffer") as ArrayBuffer;
  const reportFileName = `telecom_report_${reportDate || "journalier"}.pdf`;
  await saveBytes(pdfBytes, reportFileName, "pdf");

  // Stage the exported PDF directly onto the Virtual Desktop
  try {
    const dataUrl = arrayBufferToDataUrl(pdfBytes);
    const fileId = useDesktopStore.getState().addDesktopFile({
      name: reportFileName,
      kind: "pdf",
      size: pdfBytes.byteLength,
      dataUrl,
      metadata: {
        reportDate,
        totalAmount: kpi.totalAmount,
        totalTransactions: kpi.totalTransactions,
        successRate: kpi.successRate,
        summary: deckBrief?.brief?.executiveSummary,
        kpis: kpiRows.map(([label, value]) => ({ label, value })),
        findings: deckBrief?.brief?.keyFindings,
        actions: deckBrief?.brief?.recommendedActions,
      },
    });

    toast.success("Rapport placé sur le Bureau", {
      description: `« ${reportFileName} » est maintenant disponible sur le Bureau`,
      action: {
        label: "Ouvrir",
        onClick: () => {
          useDesktopStore.getState().openApp("pdf-viewer", {
            title: reportFileName,
            props: { fileId },
          });
        },
      },
    });
  } catch (fileErr) {
    console.warn("Could not stage PDF to desktop store:", fileErr);
  }
}
