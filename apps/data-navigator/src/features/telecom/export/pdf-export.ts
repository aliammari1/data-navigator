/**
 * PDF report generation for the Telecom Dashboard.
 *
 * Uses jsPDF and jspdf-autotable to construct a multi-page A4 PDF report with
 * executive summaries, KPI metrics, canal breakdowns, operators, regions,
 * and hourly activity. Saved through the shared document export bridge.
 */

import { brandingColor, brandingLogo, getExportBranding } from "@/core/branding/export-branding";
import { captureTelecomExport } from "@/features/desktop/lib/editable-export";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import type { TelecomDeckBrief } from "@/features/telecom/lib/deck-ai";
import { fmtN } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import type { AIInsight, OverviewExportSectionKey } from "@/features/telecom/types";
import { saveBytes } from "@/platform/viz";

export interface TelecomPdfExportOptions {
  download?: boolean;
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

export async function exportTelecomPdf(
  options: TelecomPdfExportOptions,
): Promise<ArrayBuffer | undefined> {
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

  const branding = await getExportBranding();
  const logo = brandingLogo(branding);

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

  // ── Unified Corporate Design Palette ─────────────────────────────────
  const C_NAVY = [30, 41, 59] as [number, number, number]; // Slate-800
  const C_DARK = [15, 23, 42] as [number, number, number]; // Slate-900
  const accent = brandingColor(branding, "2563EB");
  const C_BLUE = [0, 2, 4].map((offset) => parseInt(accent.slice(offset, offset + 2), 16)) as [
    number,
    number,
    number,
  ];
  const C_ZEBRA = [248, 250, 252] as [number, number, number]; // Slate-50
  const C_BORDER = [226, 232, 240] as [number, number, number]; // Slate-200
  const C_MUTED = [100, 116, 139] as [number, number, number]; // Slate-500

  // ── Executive Header Banner ──────────────────────────────────────────────
  doc.setFillColor(...C_BLUE);
  doc.rect(0, 0, pageW, 2.5, "F");

  doc.setFillColor(...C_DARK);
  doc.rect(0, 2.5, pageW, 24.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("RAPPORT DE PERFORMANCE TÉLÉCOM", margin, 12);

  if (branding?.companyName.trim()) {
    doc.setFontSize(8);
    doc.text(branding.companyName.trim(), pageW - margin - (logo ? 17 : 0), 10, {
      align: "right",
      maxWidth: 52,
    });
  }
  if (logo) {
    try {
      const dimensions = doc.getImageProperties(logo.dataUri);
      const width = Math.min(14, (14 * dimensions.width) / dimensions.height);
      const height = Math.min(14, (14 * dimensions.height) / dimensions.width);
      doc.addImage(
        logo.dataUri,
        logo.type === "png" ? "PNG" : "JPEG",
        pageW - margin - width,
        6,
        width,
        height,
      );
    } catch {
      // A corrupt logo must not prevent the report from being exported.
    }
  }

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(147, 197, 253); // Light Blue-300
  doc.text("SYNTHÈSE EXÉCUTIVE DES TRANSACTIONS, CANAUX & REVENUS", margin, 17.5);

  const dateLabel = reportDate ? `Date : ${reportDate}` : "";
  const fileLabel = fileName ? `  |  Fichier : ${fileName}` : "";
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225); // Slate-300
  doc.text(
    `${dateLabel}${fileLabel}  |  Généré le ${new Date().toLocaleString("fr-TN")}`,
    margin,
    22.5,
  );
  doc.setTextColor(0, 0, 0);

  let y = 33;

  const renderSectionHeader = (title: string, threshold = 235) => {
    if (y > threshold) {
      doc.addPage();
      y = 20;
    }
    // Blue accent vertical badge
    doc.setFillColor(...C_BLUE);
    doc.roundedRect(margin, y - 3.8, 2.5, 4.6, 0.5, 0.5, "F");

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...C_NAVY);
    doc.text(title, margin + 5, y);

    // Subtle line divider extending to right margin
    const titleWidth = doc.getTextWidth(title);
    doc.setDrawColor(...C_BORDER);
    doc.setLineWidth(0.2);
    if (margin + 8 + titleWidth < pageW - margin) {
      doc.line(margin + 7 + titleWidth, y - 1, pageW - margin, y - 1);
    }
    y += 3;
  };

  const tableBaseStyles = {
    font: "helvetica" as const,
    fontSize: 7.5,
    textColor: C_DARK,
    cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 },
    lineColor: C_BORDER,
    lineWidth: 0.15,
  };

  const tableHeadStyles = {
    fillColor: C_NAVY,
    textColor: 255,
    fontStyle: "bold" as const,
    fontSize: 7.5,
    cellPadding: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 },
  };

  // ── Executive KPI Scorecard Grid (Page 1) ──
  const kpiTotal = kpi.totalTransactions.toLocaleString("fr-TN");
  const kpiSuccess = `${kpi.successRate.toFixed(2)} %`;
  const kpiAmount = `${new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(kpi.totalAmount)} TND`;
  const kpiAvg = `${new Intl.NumberFormat("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(kpi.avgAmount)} TND`;

  renderSectionHeader("Indicateurs Clés (KPIs)");
  autoTable(doc, {
    startY: y,
    head: [["VOLUME TOTAL", "TAUX DE RÉUSSITE", "VOLUME ENCAISSÉ", "PANIER MOYEN"]],
    body: [
      [kpiTotal, kpiSuccess, kpiAmount, kpiAvg],
      [
        "Transactions analysées",
        `${kpi.declinedCount.toLocaleString("fr-TN")} échecs`,
        "Chiffre d'affaires brut",
        `${kpi.uniqueCustomers?.toLocaleString("fr-TN") ?? 0} clients uniques`,
      ],
    ],
    headStyles: {
      fillColor: C_NAVY,
      textColor: 255,
      fontStyle: "bold",
      fontSize: 7.5,
      halign: "center",
      cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 },
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 },
      halign: "center",
      lineColor: C_BORDER,
      lineWidth: 0.15,
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.row.index === 0) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fontSize = 10;
        if (data.column.index === 1) data.cell.styles.textColor = [22, 101, 52];
        else if (data.column.index === 2) data.cell.styles.textColor = [37, 99, 235];
        else data.cell.styles.textColor = C_DARK;
      }
      if (data.section === "body" && data.row.index === 1) {
        data.cell.styles.textColor = C_MUTED;
        data.cell.styles.fontSize = 6.8;
      }
    },
    margin: { left: margin, right: margin },
    tableWidth: pageW - margin * 2,
  });
  y = autotableEndY(y) + 4;

  // Detailed KPI Breakdown Table
  if (kpiRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [["Métrique", "Valeur"]],
      body: kpiRows.map(([k, v]) => [k, String(v)]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 105, fontStyle: "bold" },
        1: { cellWidth: pageW - margin * 2 - 105, halign: "right" },
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Executive Brief / Narrative ──
  if (deckBrief) {
    renderSectionHeader(
      deckBrief.source === "ai" ? "Synthèse Exécutive IA" : "Synthèse Exécutive Métier",
      220,
    );
    autoTable(doc, {
      startY: y,
      head: [["Section", "Analyse & Constats Clés"]],
      body: [
        ["Résumé Exécutif", deckBrief.brief.executiveSummary],
        ...deckBrief.brief.keyFindings
          .slice(0, 5)
          .map((finding) => [
            `${finding.risk.toUpperCase()} · ${finding.title}`,
            `${finding.summary}\n${finding.bullets.map((b) => `• ${b}`).join("\n")}`,
          ]),
        [
          "Actions Recommandées",
          deckBrief.brief.recommendedActions.map((a) => `• ${a}`).join("\n"),
        ],
      ],
      headStyles: tableHeadStyles,
      styles: { ...tableBaseStyles, overflow: "linebreak" },
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 42, fontStyle: "bold", textColor: C_DARK },
        1: { cellWidth: pageW - margin * 2 - 42 },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 0) {
          const raw = String(data.cell.raw);
          if (raw.startsWith("HIGH") || raw.startsWith("ÉLEVÉ")) {
            data.cell.styles.textColor = [185, 28, 28];
          } else if (raw.startsWith("MEDIUM") || raw.startsWith("MOYEN")) {
            data.cell.styles.textColor = [180, 83, 9];
          } else if (raw.startsWith("LOW") || raw.startsWith("FAIBLE")) {
            data.cell.styles.textColor = [21, 128, 61];
          }
        }
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Assistant Insights ──
  if (includeAssistantDataset && insights.length) {
    renderSectionHeader("Assistant Métier & Contrôles", 220);
    autoTable(doc, {
      startY: y,
      head: [["Sévérité", "Titre", "Contrôle"]],
      body: insights.map((insight) => [insight.severity, insight.title, insight.body]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 26, halign: "center", fontStyle: "bold" },
        1: { cellWidth: 50, fontStyle: "bold" },
        2: { cellWidth: pageW - margin * 2 - 76 },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 0) {
          const sev = String(data.cell.raw).toLowerCase();
          if (sev === "critical" || sev === "error" || sev === "high") {
            data.cell.styles.textColor = [185, 28, 28];
          } else if (sev === "warning" || sev === "medium") {
            data.cell.styles.textColor = [180, 83, 9];
          } else {
            data.cell.styles.textColor = [21, 128, 61];
          }
        }
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Groupes Métier ──
  if (hasOverviewSection("revenueGroups") && revenueGroupRows.length) {
    renderSectionHeader("Groupes Métier & Performance", 220);
    autoTable(doc, {
      startY: y,
      head: [["Groupe", "Total", "Réussies", "Montant (TND)", "Taux %"]],
      body: revenueGroupRows.map((group) => [
        group.group,
        fmtN(group.total),
        fmtN(group.success),
        group.amount.toFixed(3),
        `${group.successRate.toFixed(1)} %`,
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 50, fontStyle: "bold" },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right", fontStyle: "bold" },
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Canaux Performance ──
  if (includeCanalDataset && canals.length) {
    renderSectionHeader("Performance par Canal", 220);
    autoTable(doc, {
      startY: y,
      head: [["Canal", "Total", "Réussies", "Échecs", "Taux %", "Montant (TND)", "Part %"]],
      body: canals.map((c) => [
        c.label,
        fmtN(c.total),
        fmtN(c.success),
        fmtN(c.declined),
        `${c.successRate.toFixed(1)} %`,
        c.amount.toFixed(3),
        `${c.share.toFixed(1)} %`,
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 44, fontStyle: "bold" },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right", fontStyle: "bold" },
        5: { halign: "right" },
        6: { halign: "right" },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 4) {
          const rate = parseFloat(String(data.cell.raw));
          if (rate < 80) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [185, 28, 28];
          } else if (rate >= 95) {
            data.cell.styles.fillColor = [220, 252, 231];
            data.cell.styles.textColor = [21, 128, 61];
          }
        }
      },
    });
    y = autotableEndY(y) + 7;

    const vfp = canals.find((canal) => canal.key === "voucher_for_payment");
    if (vfp) {
      renderSectionHeader(`${SPEC_CATEGORY_LABELS.voucherForPayment} — Annulations`, 220);
      autoTable(doc, {
        startY: y,
        head: [["Motif", "Occurrences"]],
        body: [
          ["Annulation suite génération", fmtN(vfp.annulationGeneration ?? 0)],
          ["Annulation suite Redemption", fmtN(vfp.annulationRedemption ?? 0)],
        ],
        headStyles: tableHeadStyles,
        styles: tableBaseStyles,
        alternateRowStyles: { fillColor: C_ZEBRA },
        margin: { left: margin, right: margin },
      });
      y = autotableEndY(y) + 7;
    }
  }

  // ── Statuts Répartition ──
  if (includeStatusDataset && statusData.length) {
    renderSectionHeader("Répartition par Statut", 220);
    const totalTx = statusData.reduce((s, r) => s + r.count, 0);
    autoTable(doc, {
      startY: y,
      head: [["Statut", "Occurrences", "Montant (TND)", "Part %"]],
      body: statusData.map((s) => [
        s.status,
        fmtN(s.count),
        s.amount.toFixed(3),
        `${((s.count / totalTx) * 100).toFixed(1)} %`,
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 50, fontStyle: "bold" },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 0) {
          const st = String(data.cell.raw).toUpperCase();
          if (st.includes("SUCC") || st.includes("SUCCESS")) {
            data.cell.styles.textColor = [21, 128, 61];
          } else if (st.includes("ECH") || st.includes("DECLINED") || st.includes("FAIL")) {
            data.cell.styles.textColor = [185, 28, 28];
          } else if (st.includes("INST") || st.includes("PENDING")) {
            data.cell.styles.textColor = [180, 83, 9];
          }
        }
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Opérateurs ──
  if (inclOperators && operators.length) {
    renderSectionHeader("Comptes / Opérateurs", 220);
    autoTable(doc, {
      startY: y,
      head: [["Compte", "Type", "Total", "Réussies", "Taux %", "Montant (TND)"]],
      body: operators.map((o) => [
        o.operator,
        o.accountType,
        fmtN(o.total),
        fmtN(o.success),
        `${o.successRate.toFixed(1)} %`,
        o.amount.toFixed(3),
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 42, fontStyle: "bold" },
        1: { cellWidth: 26 },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right", fontStyle: "bold" },
        5: { halign: "right" },
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Régions ──
  if (inclRegions && regions.length) {
    renderSectionHeader("Répartition Régionale", 220);
    autoTable(doc, {
      startY: y,
      head: [["Région", "Total", "Réussies", "Taux %", "Montant (TND)"]],
      body: regions.map((r) => [
        r.region,
        fmtN(r.total),
        fmtN(r.success),
        `${r.total > 0 ? ((r.success / r.total) * 100).toFixed(1) : "0.0"} %`,
        r.amount.toFixed(3),
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 45, fontStyle: "bold" },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Horaire ──
  if (includeHourlyDataset && hourly.length) {
    renderSectionHeader("Activité Horaire", 220);
    autoTable(doc, {
      startY: y,
      head: [["Heure", "Total", "Réussies", "Échecs", "Taux %", "Montant (TND)"]],
      body: hourly.map((h) => [
        `${String(h.hour).padStart(2, "0")}:00`,
        fmtN(h.total),
        fmtN(h.success),
        fmtN(h.declined),
        `${h.total > 0 ? ((h.success / h.total) * 100).toFixed(1) : "0.0"} %`,
        h.amount.toFixed(3),
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 24, fontStyle: "bold" },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right" },
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Daily Trend ──
  if (dailyTrend.length) {
    renderSectionHeader("Tendance Journalière", 220);
    autoTable(doc, {
      startY: y,
      head: [["Jour", "Total", "Réussies", "Échecs", "Montant (TND)"]],
      body: dailyTrend.map((row) => [
        row.day,
        fmtN(row.total),
        fmtN(row.success),
        fmtN(row.declined),
        row.amount.toFixed(3),
      ]),
      headStyles: tableHeadStyles,
      styles: tableBaseStyles,
      alternateRowStyles: { fillColor: C_ZEBRA },
      margin: { left: margin, right: margin },
      tableWidth: pageW - margin * 2,
      columnStyles: {
        0: { cellWidth: 32, fontStyle: "bold" },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
      },
    });
    y = autotableEndY(y) + 7;
  }

  // ── Executive Running Header & Footer ─────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Running header on pages 2+
    if (i > 1) {
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...C_MUTED);
      doc.text(
        `${branding?.companyName?.trim() || "Rapport de Performance Télécom"} — Synthèse Exécutive`,
        margin,
        10,
        { maxWidth: pageW - margin * 2 - 35 },
      );
      doc.text(reportDate || "", pageW - margin, 10, { align: "right" });
      doc.setDrawColor(...C_BORDER);
      doc.setLineWidth(0.15);
      doc.line(margin, 12, pageW - margin, 12);
    }

    // Running footer on all pages
    doc.setDrawColor(...C_BORDER);
    doc.setLineWidth(0.15);
    doc.line(margin, pageH - 12, pageW - margin, pageH - 12);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...C_MUTED);
    doc.text(
      branding?.footerText?.trim() || "Document Confidentiel — Direction des Opérations Télécom",
      margin,
      pageH - 7,
      { maxWidth: pageW - margin * 2 - 35 },
    );
    doc.text(`Page ${i} sur ${totalPages}`, pageW - margin, pageH - 7, { align: "right" });
  }

  const pdfBytes = doc.output("arraybuffer") as ArrayBuffer;
  if (options.download === false) return pdfBytes;
  const reportFileName = `telecom_report_${reportDate || "journalier"}.pdf`;
  await saveBytes(pdfBytes, reportFileName, "pdf", captureTelecomExport(options));
}
