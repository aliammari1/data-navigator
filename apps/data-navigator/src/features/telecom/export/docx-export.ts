"use client";

import {
  brandingColor,
  brandingLogo,
  fitBrandingLogo,
  getExportBranding,
} from "@/core/branding/export-branding";
import { captureTelecomExport } from "@/features/desktop/lib/editable-export";
import type { TelecomPdfExportOptions } from "@/features/telecom/export/pdf-export";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import { saveBytes } from "@/platform/viz";

const NAVY = "1E293B";
const INDIGO = "3730A3";
const PRIMARY = "4F46E5";
const INK = "0F172A";
const MUTED = "64748B";
const BORDER = "E2E8F0";
const ZEBRA = "F8FAFC";
const CALLOUT_BG = "EEF2FF";

function formatNumber(value: number): string {
  return new Intl.NumberFormat("fr-TN").format(value);
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(value);
}

/** Build an executive, publication-grade Word report from the selected telecom sections. */
export async function exportTelecomDocx(
  options: TelecomPdfExportOptions,
): Promise<ArrayBuffer | undefined> {
  if (!options.kpi) return;

  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    HeadingLevel,
    ImageRun,
    Packer,
    PageNumber,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

  const branding = await getExportBranding();
  const PRIMARY = brandingColor(branding, "4F46E5");
  const INDIGO = PRIMARY;
  const logo = brandingLogo(branding);
  const logoSize = logo ? await fitBrandingLogo(logo.dataUri, 64, 38) : null;

  function renderChartPng(
    draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
    width = 640,
    height = 260,
  ): Uint8Array | null {
    if (typeof globalThis.document === "undefined") return null;
    try {
      const canvas = globalThis.document.createElement("canvas");
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.scale(2, 2);
      draw(ctx, width, height);
      const dataUrl = canvas.toDataURL("image/png");
      if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) return null;
      const base64 = dataUrl.slice("data:image/png;base64,".length);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    } catch {
      return null;
    }
  }

  const paragraph = (
    text: string,
    heading = false,
    level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2,
    pageBreakBefore = false,
  ) =>
    new Paragraph({
      heading: heading ? level : undefined,
      pageBreakBefore,
      spacing: { before: heading ? 260 : 0, after: heading ? 120 : 90 },
      children: [
        new TextRun({
          text,
          color: heading ? INDIGO : INK,
          bold: heading,
          size: heading ? (level === HeadingLevel.HEADING_1 ? 26 : 22) : 19,
        }),
      ],
    });

  const table = (headers: string[], rows: string[][], numericCols: number[] = []) => {
    const firstColPct = headers.length > 2 ? Math.min(36, Math.round(100 * 0.32)) : 50;
    const remainingPct = 100 - firstColPct;
    const otherCount = Math.max(1, headers.length - 1);
    const otherColPct = Math.floor(remainingPct / otherCount);

    const colWidths = headers.map((_, i) => {
      if (i === 0) return firstColPct;
      if (i === headers.length - 1) return 100 - (firstColPct + otherColPct * (otherCount - 1));
      return otherColPct;
    });

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
        bottom: { style: BorderStyle.SINGLE, size: 6, color: PRIMARY },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
        insideVertical: { style: BorderStyle.NONE },
      },
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: headers.map(
            (value, i) =>
              new TableCell({
                width: { size: colWidths[i] ?? otherColPct, type: WidthType.PERCENTAGE },
                shading: { fill: NAVY },
                margins: { top: 140, bottom: 140, left: 140, right: 140 },
                children: [
                  new Paragraph({
                    alignment: numericCols.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT,
                    children: [new TextRun({ text: value, color: "FFFFFF", bold: true, size: 16 })],
                  }),
                ],
              }),
          ),
        }),
        ...rows.map(
          (row, rowIndex) =>
            new TableRow({
              cantSplit: true,
              children: row.map((value, colIndex) => {
                const isNumeric = numericCols.includes(colIndex);
                const upper = value.toUpperCase();
                let textColor = INK;
                let isBold = colIndex === 0 && !isNumeric;

                if (upper.includes("SUCC") || upper.includes("FAIBLE")) {
                  textColor = "15803D";
                  isBold = true;
                } else if (
                  upper.includes("ÉCHEC") ||
                  upper.includes("DECLINED") ||
                  upper.includes("ÉLEVÉ")
                ) {
                  textColor = "B91C1C";
                  isBold = true;
                } else if (
                  upper.includes("INST") ||
                  upper.includes("PENDING") ||
                  upper.includes("MOYEN")
                ) {
                  textColor = "B45309";
                  isBold = true;
                }

                return new TableCell({
                  width: { size: colWidths[colIndex] ?? otherColPct, type: WidthType.PERCENTAGE },
                  shading: rowIndex % 2 === 1 ? { fill: ZEBRA } : undefined,
                  margins: { top: 110, bottom: 110, left: 140, right: 140 },
                  children: [
                    new Paragraph({
                      alignment: isNumeric ? AlignmentType.RIGHT : AlignmentType.LEFT,
                      children: [
                        new TextRun({
                          text: value,
                          color: textColor,
                          size: 16,
                          bold: isBold,
                        }),
                      ],
                    }),
                  ],
                });
              }),
            }),
        ),
      ],
    });
  };

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  // ── Executive Document Header Banner ──
  const headerCard = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: PRIMARY },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE },
      insideVertical: { style: BorderStyle.NONE },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 100, type: WidthType.PERCENTAGE },
            shading: { fill: NAVY },
            margins: { top: 220, bottom: 200, left: 180, right: 180 },
            children: [
              ...(logo && logoSize
                ? [
                    new Paragraph({
                      spacing: { after: 80 },
                      children: [
                        new ImageRun({
                          type: logo.type,
                          data: logo.bytes,
                          transformation: logoSize,
                        }),
                      ],
                    }),
                  ]
                : []),
              ...(branding?.companyName?.trim()
                ? [
                    new Paragraph({
                      spacing: { after: 70 },
                      children: [
                        new TextRun({
                          text: branding.companyName.trim(),
                          color: "FFFFFF",
                          bold: true,
                          size: 18,
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: "RAPPORT DE PERFORMANCE TÉLÉCOM",
                    bold: true,
                    color: "FFFFFF",
                    size: 32,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 120 },
                children: [
                  new TextRun({
                    text: "SYNTHÈSE EXÉCUTIVE DES TRANSACTIONS, CANAUX & REVENUS",
                    bold: true,
                    color: "93C5FD",
                    size: 17,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `Date d'analyse : ${options.reportDate}   ·   Fichier source : ${options.fileName}`,
                    color: "CBD5E1",
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  children.push(headerCard);
  children.push(new Paragraph({ spacing: { after: 180 }, children: [] }));

  // ── Executive KPI Scorecard (4 Cards) ──
  const kpiScorecard = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE },
      insideVertical: { style: BorderStyle.NONE },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: ZEBRA },
            margins: { top: 120, bottom: 120, left: 100, right: 100 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: PRIMARY },
              right: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
            },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "TRANSACTIONS TOTALES",
                    bold: true,
                    color: MUTED,
                    size: 13,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: formatNumber(options.kpi.totalTransactions),
                    bold: true,
                    color: NAVY,
                    size: 26,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: ZEBRA },
            margins: { top: 120, bottom: 120, left: 100, right: 100 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: "10B981" },
              right: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
            },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "TAUX DE RÉUSSITE",
                    bold: true,
                    color: MUTED,
                    size: 13,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${options.kpi.successRate.toFixed(2)} %`,
                    bold: true,
                    color: "047857",
                    size: 26,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: ZEBRA },
            margins: { top: 120, bottom: 120, left: 100, right: 100 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: INDIGO },
              right: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
            },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "VOLUME ENCAISSÉ",
                    bold: true,
                    color: MUTED,
                    size: 13,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${formatAmount(options.kpi.totalAmount)} TND`,
                    bold: true,
                    color: NAVY,
                    size: 22,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: ZEBRA },
            margins: { top: 120, bottom: 120, left: 100, right: 100 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: "F59E0B" },
              right: { style: BorderStyle.SINGLE, size: 2, color: BORDER },
            },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "PANIER MOYEN",
                    bold: true,
                    color: MUTED,
                    size: 13,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${formatAmount(options.kpi.avgAmount)} TND`,
                    bold: true,
                    color: NAVY,
                    size: 22,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  children.push(kpiScorecard);
  children.push(new Paragraph({ spacing: { after: 140 }, children: [] }));

  function addTable(
    title: string,
    headers: string[],
    rows: string[][],
    numericCols: number[] = [],
    pageBreak = false,
  ): void {
    if (rows.length === 0) return;
    children.push(
      paragraph(title, true, HeadingLevel.HEADING_2, pageBreak),
      table(headers, rows, numericCols),
    );
  }

  // ── Indicateurs clés ──
  addTable(
    "Indicateurs clés",
    ["Métrique", "Valeur"],
    options.kpiRows.map(([name, value]) => [name, String(value)]),
    [1],
  );

  // ── Executive Brief & Key Findings ──
  if (options.deckBrief) {
    const { brief, source } = options.deckBrief;
    children.push(
      paragraph(
        source === "ai"
          ? "Synthèse Stratégique & Analyse Métier"
          : "Synthèse Locale de Performance",
        true,
      ),
    );

    // Callout box for executive summary
    const callout = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.SINGLE, size: 6, color: PRIMARY },
        right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.NONE },
        insideVertical: { style: BorderStyle.NONE },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 100, type: WidthType.PERCENTAGE },
              shading: { fill: CALLOUT_BG },
              margins: { top: 120, bottom: 120, left: 140, right: 140 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: brief.executiveSummary,
                      color: INK,
                      size: 18,
                      italics: true,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });
    children.push(callout);
    children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));

    for (const finding of brief.keyFindings) {
      children.push(paragraph(finding.title, true, HeadingLevel.HEADING_3));
      children.push(paragraph(finding.summary));
      for (const bullet of finding.bullets) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { before: 40, after: 40 },
            children: [new TextRun({ text: bullet, color: INK, size: 17 })],
          }),
        );
      }
    }
    if (brief.recommendedActions.length) {
      children.push(paragraph("Actions recommandées", true, HeadingLevel.HEADING_3));
      for (const action of brief.recommendedActions) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { before: 40, after: 40 },
            children: [new TextRun({ text: action, color: INK, size: 17, bold: true })],
          }),
        );
      }
    }
  }

  if (options.includeAssistantDataset) {
    addTable(
      "Assistant métier",
      ["Sévérité", "Titre", "Contrôle"],
      options.insights.map((item) => [item.severity, item.title, item.body]),
    );
  }

  if (options.hasOverviewSection("revenueGroups")) {
    addTable(
      "Groupes métier",
      ["Groupe", "Total", "Réussies", "Montant (TND)", "Taux %"],
      options.revenueGroupRows.map((row) => [
        row.group,
        formatNumber(row.total),
        formatNumber(row.success),
        formatAmount(row.amount),
        `${row.successRate.toFixed(1)} %`,
      ]),
      [1, 2, 3, 4],
    );
  }

  if (options.includeCanalDataset) {
    if (options.canals.length > 0) {
      const canalChartBytes = renderChartPng(
        (ctx, width, height) => {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = "#1E293B";
          ctx.font = "bold 13px system-ui, sans-serif";
          ctx.fillText("Volumes par Canal de Distribution", 16, 24);

          const list = options.canals.slice(0, 6);
          const maxVal = Math.max(...list.map((c) => c.total), 1);
          const barH = 20;
          const startY = 44;
          const maxBarW = width - 260;

          list.forEach((c, i) => {
            const y = startY + i * (barH + 12);
            ctx.fillStyle = "#475569";
            ctx.font = "11px system-ui, sans-serif";
            ctx.fillText(c.label.slice(0, 22), 16, y + 14);

            const barW = Math.max(4, Math.round((c.total / maxVal) * maxBarW));
            const succW = Math.max(2, Math.round((c.success / maxVal) * maxBarW));

            // Background total bar
            ctx.fillStyle = "#EEF2FF";
            ctx.fillRect(160, y, maxBarW, barH);

            // Total bar
            ctx.fillStyle = "#4F46E5";
            ctx.fillRect(160, y, barW, barH);

            // Success portion
            ctx.fillStyle = "#10B981";
            ctx.fillRect(160, y, succW, barH);

            ctx.fillStyle = "#1E293B";
            ctx.font = "bold 10px monospace";
            ctx.fillText(`${formatNumber(c.total)} (${c.share.toFixed(1)}%)`, 168 + barW, y + 14);
          });
        },
        640,
        260,
      );

      if (canalChartBytes) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 160, after: 120 },
            children: [
              new ImageRun({
                type: "png",
                data: canalChartBytes,
                transformation: { width: 540, height: 220 },
              }),
            ],
          }),
        );
      }
    }

    addTable(
      "Performance par canal",
      ["Canal", "Total", "Réussies", "Échecs", "Taux %", "Montant (TND)"],
      options.canals.map((row) => [
        row.label,
        formatNumber(row.total),
        formatNumber(row.success),
        formatNumber(row.declined),
        `${row.successRate.toFixed(1)} %`,
        formatAmount(row.amount),
      ]),
      [1, 2, 3, 4, 5],
      true,
    );

    const vfp = options.canals.find((canal) => canal.key === "voucher_for_payment");
    if (vfp) {
      addTable(
        `${SPEC_CATEGORY_LABELS.voucherForPayment} — Annulations`,
        ["Motif", "Occurrences"],
        [
          ["Annulation suite génération", formatNumber(vfp.annulationGeneration ?? 0)],
          ["Annulation suite Redemption", formatNumber(vfp.annulationRedemption ?? 0)],
        ],
        [1],
      );
    }
  }

  if (options.includeStatusDataset) {
    if (options.statusData.length > 0) {
      const statusChartBytes = renderChartPng(
        (ctx, width, height) => {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = "#1E293B";
          ctx.font = "bold 13px system-ui, sans-serif";
          ctx.fillText("Répartition des Transactions par Statut", 16, 24);

          const totalTransactions = options.statusData.reduce((sum, s) => sum + s.count, 0);
          const centerX = 130;
          const centerY = 135;
          const outerR = 75;
          const innerR = 46;

          let startAngle = -Math.PI / 2;
          options.statusData.forEach((s) => {
            const sliceAngle =
              totalTransactions > 0 ? (s.count / totalTransactions) * (2 * Math.PI) : 0;
            const endAngle = startAngle + sliceAngle;

            const u = s.status.toUpperCase();
            const color = u.includes("SUCC")
              ? "#10B981"
              : u.includes("ECHEC") || u.includes("DECLINED")
                ? "#EF4444"
                : u.includes("INST") || u.includes("PENDING")
                  ? "#F59E0B"
                  : "#6366F1";

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(centerX, centerY, outerR, startAngle, endAngle);
            ctx.arc(centerX, centerY, innerR, endAngle, startAngle, true);
            ctx.closePath();
            ctx.fill();

            startAngle = endAngle;
          });

          // Center label
          ctx.fillStyle = "#0F172A";
          ctx.font = "bold 13px monospace";
          ctx.textAlign = "center";
          ctx.fillText(formatNumber(totalTransactions), centerX, centerY + 3);
          ctx.font = "9px system-ui, sans-serif";
          ctx.fillStyle = "#64748B";
          ctx.fillText("Total Flux", centerX, centerY + 18);
          ctx.textAlign = "left";

          // Legend on right
          options.statusData.forEach((s, i) => {
            const y = 50 + i * 36;
            const u = s.status.toUpperCase();
            const color = u.includes("SUCC")
              ? "#10B981"
              : u.includes("ECHEC") || u.includes("DECLINED")
                ? "#EF4444"
                : u.includes("INST") || u.includes("PENDING")
                  ? "#F59E0B"
                  : "#6366F1";

            ctx.fillStyle = color;
            ctx.fillRect(260, y, 12, 12);

            ctx.fillStyle = "#1E293B";
            ctx.font = "bold 11px system-ui, sans-serif";
            ctx.fillText(s.status, 280, y + 10);

            const pct =
              totalTransactions > 0 ? ((s.count / totalTransactions) * 100).toFixed(1) : "0";
            ctx.fillStyle = "#64748B";
            ctx.font = "10px monospace";
            ctx.fillText(
              `${formatNumber(s.count)} trans. · ${pct}% · ${formatAmount(s.amount)} TND`,
              280,
              y + 24,
            );
          });
        },
        640,
        240,
      );

      if (statusChartBytes) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 160, after: 120 },
            children: [
              new ImageRun({
                type: "png",
                data: statusChartBytes,
                transformation: { width: 540, height: 200 },
              }),
            ],
          }),
        );
      }
    }

    addTable(
      "Répartition par statut",
      ["Statut", "Occurrences", "Montant (TND)"],
      options.statusData.map((row) => [
        row.status,
        formatNumber(row.count),
        formatAmount(row.amount),
      ]),
      [1, 2],
    );
  }

  if (options.inclOperators) {
    addTable(
      "Comptes et opérateurs",
      ["Compte", "Type", "Total", "Réussies", "Taux %"],
      options.operators.map((row) => [
        row.operator,
        row.accountType,
        formatNumber(row.total),
        formatNumber(row.success),
        `${row.successRate.toFixed(1)} %`,
      ]),
      [2, 3, 4],
      true,
    );
  }

  if (options.inclRegions) {
    addTable(
      "Répartition régionale",
      ["Région", "Total", "Réussies", "Montant (TND)"],
      options.regions.map((row) => [
        row.region,
        formatNumber(row.total),
        formatNumber(row.success),
        formatAmount(row.amount),
      ]),
      [1, 2, 3],
    );
  }

  if (options.includeHourlyDataset) {
    if (options.hourly.length > 0) {
      const hourlyChartBytes = renderChartPng(
        (ctx, width, height) => {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = "#1E293B";
          ctx.font = "bold 13px system-ui, sans-serif";
          ctx.fillText("Activité Horaire des Flux (24h)", 16, 24);

          const maxVal = Math.max(...options.hourly.map((h) => h.total), 1);
          const chartX = 30;
          const chartY = 36;
          const chartW = width - 40;
          const chartH = height - 60;

          const barW = Math.max(3, Math.floor(chartW / options.hourly.length) - 4);
          options.hourly.forEach((h, i) => {
            const x = chartX + i * (barW + 4);
            const barHeight = Math.round((h.total / maxVal) * chartH);
            const succHeight = Math.round((h.success / maxVal) * chartH);

            // Total bar
            ctx.fillStyle = "#818CF8";
            ctx.fillRect(x, chartY + chartH - barHeight, barW, barHeight);

            // Success bar
            ctx.fillStyle = "#10B981";
            ctx.fillRect(x, chartY + chartH - succHeight, barW, succHeight);

            // Hour label every 4 hours
            if (h.hour % 4 === 0 || i === options.hourly.length - 1) {
              ctx.fillStyle = "#64748B";
              ctx.font = "9px monospace";
              ctx.fillText(`${String(h.hour).padStart(2, "0")}h`, x, chartY + chartH + 16);
            }
          });
        },
        640,
        220,
      );

      if (hourlyChartBytes) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 160, after: 120 },
            children: [
              new ImageRun({
                type: "png",
                data: hourlyChartBytes,
                transformation: { width: 540, height: 185 },
              }),
            ],
          }),
        );
      }
    }

    addTable(
      "Activité horaire",
      ["Heure", "Total", "Réussies", "Échecs", "Montant (TND)"],
      options.hourly.map((row) => [
        `${String(row.hour).padStart(2, "0")}:00`,
        formatNumber(row.total),
        formatNumber(row.success),
        formatNumber(row.declined),
        formatAmount(row.amount),
      ]),
      [1, 2, 3, 4],
      true,
    );
  }

  addTable(
    "Tendance quotidienne",
    ["Jour", "Total", "Réussies", "Échecs", "Montant (TND)"],
    options.dailyTrend.map((row) => [
      row.day,
      formatNumber(row.total),
      formatNumber(row.success),
      formatNumber(row.declined),
      formatAmount(row.amount),
    ]),
    [1, 2, 3, 4],
    true,
  );

  const document = new Document({
    creator: branding?.companyName?.trim() || "Data Navigator",
    title: `Rapport Télécom Journalier — ${options.reportDate}`,
    styles: {
      default: {
        document: {
          run: { font: "Aptos", size: 19, color: INK },
        },
      },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 900, right: 900, bottom: 900, left: 900 } },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${branding?.companyName?.trim() || "Data Navigator"}  ·  Rapport Télécom  ·  ${options.reportDate}`,
                    color: MUTED,
                    size: 15,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
        footers: {
          default: new Footer({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.NONE },
                  bottom: { style: BorderStyle.NONE },
                  left: { style: BorderStyle.NONE },
                  right: { style: BorderStyle.NONE },
                  insideHorizontal: { style: BorderStyle.NONE },
                  insideVertical: { style: BorderStyle.NONE },
                },
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: 70, type: WidthType.PERCENTAGE },
                        borders: {
                          top: { style: BorderStyle.NONE },
                          bottom: { style: BorderStyle.NONE },
                          left: { style: BorderStyle.NONE },
                          right: { style: BorderStyle.NONE },
                        },
                        children: [
                          new Paragraph({
                            children: [
                              new TextRun({
                                text:
                                  branding?.footerText?.trim() ||
                                  "Document Confidentiel — Direction des Opérations Télécom",
                                color: MUTED,
                                size: 15,
                              }),
                            ],
                          }),
                        ],
                      }),
                      new TableCell({
                        width: { size: 30, type: WidthType.PERCENTAGE },
                        borders: {
                          top: { style: BorderStyle.NONE },
                          bottom: { style: BorderStyle.NONE },
                          left: { style: BorderStyle.NONE },
                          right: { style: BorderStyle.NONE },
                        },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.RIGHT,
                            children: [
                              new TextRun({
                                text: "Page ",
                                color: MUTED,
                                size: 15,
                              }),
                              new TextRun({
                                children: [PageNumber.CURRENT],
                                color: MUTED,
                                size: 15,
                                bold: true,
                              }),
                              new TextRun({
                                text: " / ",
                                color: MUTED,
                                size: 15,
                              }),
                              new TextRun({
                                children: [PageNumber.TOTAL_PAGES],
                                color: MUTED,
                                size: 15,
                                bold: true,
                              }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        },
      },
    ],
  });

  const buffer = await Packer.toBuffer(document);
  const bytes = new Uint8Array(buffer).slice().buffer;
  if (options.download === false) return bytes;
  await saveBytes(
    bytes,
    `telecom_report_${options.reportDate}.docx`,
    "docx",
    captureTelecomExport(options),
  );
}
