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

const DEFAULT_COLORS = {
  ink: "0F172A",
  navy: "1E293B",
  indigo: "4F46E5",
  indigoDark: "3730A3",
  muted: "64748B",
  pale: "F8FAFC",
  white: "FFFFFF",
  line: "E2E8F0",
  teal: "0F766E",
  emerald: "10B981",
  amber: "F59E0B",
  rose: "EF4444",
};

function shortText(value: string, max = 96): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function number(value: number): string {
  return new Intl.NumberFormat("fr-TN").format(value);
}

/** Create an executive, publication-grade widescreen presentation. */
export async function exportTelecomPptx(
  options: TelecomPdfExportOptions,
): Promise<ArrayBuffer | undefined> {
  if (!options.kpi) return;

  const branding = await getExportBranding();
  const accent = brandingColor(branding, DEFAULT_COLORS.indigo);
  const COLORS = { ...DEFAULT_COLORS, indigo: accent, indigoDark: accent };
  const logo = brandingLogo(branding);
  const logoSize = logo ? await fitBrandingLogo(logo.dataUri, 1.4, 0.7) : null;

  const { default: PptxGenJS } = await import("pptxgenjs");
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = branding?.companyName?.trim() || "Data Navigator";
  deck.subject = "Rapport Télécom Journalier";
  deck.title = `Rapport Télécom Journalier — ${options.reportDate}`;
  deck.theme = { headFontFace: "Aptos Display", bodyFontFace: "Aptos" };

  let slideNumber = 0;
  function addSlide(title: string, eyebrow: string) {
    const slide = deck.addSlide();
    slideNumber += 1;
    slide.background = { color: COLORS.white };

    // Top accent bar
    slide.addShape(deck.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.12,
      line: { color: COLORS.indigo },
      fill: { color: COLORS.indigo },
    });

    // Eyebrow
    slide.addText(eyebrow.toUpperCase(), {
      x: 0.7,
      y: 0.38,
      w: 11.8,
      h: 0.24,
      fontFace: "Aptos",
      fontSize: 10,
      bold: true,
      color: COLORS.indigo,
      margin: 0,
    });

    // Slide Title
    slide.addText(title, {
      x: 0.7,
      y: 0.74,
      w: 11.8,
      h: 0.58,
      fontFace: "Aptos Display",
      fontSize: 26,
      bold: true,
      color: COLORS.navy,
      margin: 0,
      breakLine: false,
    });

    // Bottom subtle divider
    slide.addShape(deck.ShapeType.line, {
      x: 0.7,
      y: 7.02,
      w: 11.93,
      h: 0,
      line: { color: COLORS.line, width: 1 },
    });

    // Footer Metadata
    slide.addText(
      shortText(
        branding?.footerText?.trim() ||
          `Rapport Télécom  ·  Data Navigator  ·  ${options.reportDate}`,
        85,
      ),
      {
        x: 0.7,
        y: 7.1,
        w: 8,
        h: 0.2,
        fontSize: 9,
        color: COLORS.muted,
        margin: 0,
      },
    );

    // Slide Number
    slide.addText(String(slideNumber).padStart(2, "0"), {
      x: 11.93,
      y: 7.1,
      w: 0.7,
      h: 0.2,
      fontSize: 9,
      color: COLORS.muted,
      align: "right",
      margin: 0,
    });

    return slide;
  }

  // ── Cover Slide ──
  const cover = addSlide("Rapport Télécom Journalier", "Performance transactionnelle");
  if (branding?.companyName?.trim()) {
    cover.addText(shortText(branding.companyName.trim(), 70), {
      x: 1.2,
      y: 5.6,
      w: 8.6,
      h: 0.35,
      fontSize: 16,
      bold: true,
      color: COLORS.indigo,
      margin: 0,
    });
  }
  if (logo && logoSize) {
    cover.addImage({
      data: logo.dataUri,
      x: 11.4 - logoSize.width,
      y: 5.4,
      w: logoSize.width,
      h: logoSize.height,
    });
  }
  cover.addShape(deck.ShapeType.rect, {
    x: 0.7,
    y: 1.7,
    w: 11.93,
    h: 4.8,
    rectRadius: 0.15,
    line: { color: COLORS.line },
    fill: { color: COLORS.pale },
  });

  // Cover Card Inner
  cover.addShape(deck.ShapeType.rect, {
    x: 1.2,
    y: 2.2,
    w: 10.93,
    h: 0.08,
    fill: { color: COLORS.indigo },
    line: { color: COLORS.indigo },
  });

  cover.addText("TABLEAU DE BORD EXÉCUTIF", {
    x: 1.2,
    y: 2.45,
    w: 10,
    h: 0.3,
    fontSize: 12,
    bold: true,
    color: COLORS.teal,
    margin: 0,
  });

  cover.addText(`Synthèse Journalière — ${options.reportDate}`, {
    x: 1.2,
    y: 2.85,
    w: 10.5,
    h: 0.8,
    fontSize: 34,
    bold: true,
    color: COLORS.navy,
    margin: 0,
  });

  cover.addText(`Source de données : ${shortText(options.fileName, 80)}`, {
    x: 1.2,
    y: 3.8,
    w: 10.5,
    h: 0.35,
    fontSize: 14,
    color: COLORS.muted,
    margin: 0,
  });

  cover.addText(
    "Ce document regroupe les indicateurs clés de performance (KPI), la ventilation par canal et statut, ainsi que les analyses décisionnelles du réseau télécom.",
    {
      x: 1.2,
      y: 4.4,
      w: 10.5,
      h: 0.8,
      fontSize: 13,
      color: COLORS.ink,
      margin: 0,
    },
  );

  // ── KPI Dashboard Slide ──
  if (options.kpiRows.length) {
    const kpiSlide = addSlide("Indicateurs clés de performance", "Synthèse");

    // 4 Primary Hero Cards
    const heroColors = [COLORS.indigo, COLORS.emerald, COLORS.teal, COLORS.amber];
    const heroKpis = options.kpiRows.slice(0, 4).map(([label, value], i) => ({
      label: String(label),
      value: String(value),
      color: heroColors[i] || COLORS.indigo,
    }));

    heroKpis.forEach((kpi, i) => {
      const x = 0.7 + i * 3.05;
      kpiSlide.addShape(deck.ShapeType.rect, {
        x,
        y: 1.6,
        w: 2.8,
        h: 2.1,
        rectRadius: 0.1,
        line: { color: COLORS.line },
        fill: { color: COLORS.pale },
      });
      // Top color indicator
      kpiSlide.addShape(deck.ShapeType.rect, {
        x,
        y: 1.6,
        w: 2.8,
        h: 0.08,
        line: { color: kpi.color },
        fill: { color: kpi.color },
      });
      kpiSlide.addText(kpi.label, {
        x: x + 0.2,
        y: 1.85,
        w: 2.4,
        h: 0.35,
        fontSize: 10,
        bold: true,
        color: COLORS.muted,
        margin: 0,
      });
      kpiSlide.addText(kpi.value, {
        x: x + 0.2,
        y: 2.3,
        w: 2.4,
        h: 0.9,
        fontSize: 26,
        bold: true,
        color: COLORS.navy,
        margin: 0,
      });
    });

    // Secondary KPI Grid Table
    const secondaryRows = options.kpiRows.slice(4);
    if (secondaryRows.length) {
      const secTable = [
        ["Indicateur secondaire", "Valeur"],
        ...secondaryRows.map(([k, v]) => [k, String(v)]),
      ];
      kpiSlide.addTable(
        secTable.map((row, idx) =>
          row.map((cell) => ({
            text: cell,
            options:
              idx === 0
                ? { bold: true, color: COLORS.white, fill: { color: COLORS.navy } }
                : { color: COLORS.ink, fill: { color: idx % 2 ? COLORS.pale : COLORS.white } },
          })),
        ),
        {
          x: 0.7,
          y: 4.0,
          w: 11.93,
          h: 2.6,
          colW: [7.93, 4.0],
          rowH: 0.36,
          border: { type: "solid", color: COLORS.line, pt: 0.5 },
          fontFace: "Aptos",
          fontSize: 11,
          valign: "middle",
        },
      );
    }
  }

  // ── Executive Narrative & Key Findings ──
  if (options.deckBrief) {
    const brief = options.deckBrief.brief;
    const slide = addSlide(
      "Synthèse exécutive & analyse métier",
      options.deckBrief.source === "ai" ? "Analyse IA" : "Analyse locale",
    );

    // Executive summary callout box
    slide.addShape(deck.ShapeType.rect, {
      x: 0.7,
      y: 1.6,
      w: 11.93,
      h: 1.5,
      rectRadius: 0.1,
      line: { color: COLORS.line },
      fill: { color: COLORS.pale },
    });
    slide.addShape(deck.ShapeType.rect, {
      x: 0.7,
      y: 1.6,
      w: 0.1,
      h: 1.5,
      line: { color: COLORS.indigo },
      fill: { color: COLORS.indigo },
    });
    slide.addText(shortText(brief.executiveSummary, 480), {
      x: 1.0,
      y: 1.75,
      w: 11.4,
      h: 1.2,
      fontSize: 16,
      color: COLORS.ink,
      margin: 0,
      valign: "middle",
    });

    // 3 Key Findings Side-by-Side Cards
    brief.keyFindings.slice(0, 3).forEach((finding, i) => {
      const x = 0.7 + i * 4.08;
      slide.addShape(deck.ShapeType.rect, {
        x,
        y: 3.4,
        w: 3.75,
        h: 3.2,
        rectRadius: 0.1,
        line: { color: COLORS.line },
        fill: { color: COLORS.white },
      });
      slide.addText(shortText(finding.title, 55), {
        x: x + 0.2,
        y: 3.6,
        w: 3.35,
        h: 0.5,
        fontSize: 14,
        bold: true,
        color: COLORS.indigo,
        margin: 0,
      });
      slide.addText(shortText(finding.summary, 180), {
        x: x + 0.2,
        y: 4.2,
        w: 3.35,
        h: 1.0,
        fontSize: 11,
        color: COLORS.ink,
        margin: 0,
        valign: "top",
      });
      if (finding.bullets.length) {
        slide.addText(
          finding.bullets
            .slice(0, 2)
            .map((b) => `• ${b}`)
            .join("\n"),
          {
            x: x + 0.2,
            y: 5.3,
            w: 3.35,
            h: 1.1,
            fontSize: 10,
            color: COLORS.muted,
            margin: 0,
            valign: "top",
          },
        );
      }
    });

    if (brief.recommendedActions.length) {
      const actionsSlide = addSlide("Actions stratégiques recommandées", "Plan d'action");
      brief.recommendedActions.slice(0, 5).forEach((action, i) => {
        const y = 1.8 + i * 0.95;
        actionsSlide.addShape(deck.ShapeType.rect, {
          x: 0.7,
          y,
          w: 11.93,
          h: 0.75,
          rectRadius: 0.08,
          line: { color: COLORS.line },
          fill: { color: COLORS.pale },
        });
        actionsSlide.addShape(deck.ShapeType.ellipse, {
          x: 0.95,
          y: y + 0.2,
          w: 0.35,
          h: 0.35,
          line: { color: COLORS.indigo },
          fill: { color: COLORS.indigo },
        });
        actionsSlide.addText(String(i + 1), {
          x: 0.95,
          y: y + 0.2,
          w: 0.35,
          h: 0.35,
          fontSize: 11,
          bold: true,
          color: COLORS.white,
          align: "center",
          valign: "middle",
          margin: 0,
        });
        actionsSlide.addText(shortText(action, 170), {
          x: 1.5,
          y: y + 0.15,
          w: 10.8,
          h: 0.45,
          fontSize: 13,
          bold: true,
          color: COLORS.navy,
          margin: 0,
        });
      });
    }
  }

  // ── Structured Data Slide Helper ──
  function addDataSlides(title: string, headers: string[], rows: string[][]): void {
    if (!rows.length) return;
    const pageSize = 11;

    // Detect numeric columns across data rows
    const isNumericCol = headers.map((_, colIdx) => {
      const sample = rows.slice(0, 5).map((r) => r[colIdx]?.trim() ?? "");
      return (
        sample.length > 0 &&
        sample.every(
          (val) =>
            val === "" ||
            /^[\d\s.,+-]+%?$/.test(val) ||
            /^\d{2}:\d{2}$/.test(val) ||
            /TND/i.test(val),
        )
      );
    });

    // Proportional column widths: give label column more space, compact for numbers
    const totalW = 11.93;
    const firstColW = headers.length > 2 ? Math.min(3.6, totalW * 0.32) : totalW * 0.5;
    const remainingW = totalW - firstColW;
    const colW = headers.map((_, i) =>
      i === 0 ? firstColW : remainingW / Math.max(1, headers.length - 1),
    );

    for (let start = 0; start < rows.length; start += pageSize) {
      const slide = addSlide(start ? `${title} (suite)` : title, "Analyse détaillée");
      const pageRows = rows.slice(start, start + pageSize);

      const tableRows = [headers, ...pageRows].map((row, rowIndex) =>
        row.map((value, colIndex) => {
          const isHeader = rowIndex === 0;
          const isNum = isNumericCol[colIndex];
          const text = shortText(value, isHeader ? 32 : 54);

          let textColor = isHeader ? COLORS.white : COLORS.ink;
          let isBold = isHeader || (colIndex === 0 && !isNum);

          if (!isHeader) {
            const upper = text.toUpperCase();
            if (upper.includes("SUCC") || upper.includes("FAIBLE") || upper.includes("LOW")) {
              textColor = COLORS.emerald;
              isBold = true;
            } else if (
              upper.includes("ÉCHEC") ||
              upper.includes("DECLINED") ||
              upper.includes("ÉLEVÉ") ||
              upper.includes("HIGH")
            ) {
              textColor = COLORS.rose;
              isBold = true;
            } else if (
              upper.includes("INST") ||
              upper.includes("PENDING") ||
              upper.includes("MOYEN") ||
              upper.includes("MEDIUM")
            ) {
              textColor = COLORS.amber;
              isBold = true;
            }
          }

          return {
            text,
            options: {
              bold: isBold,
              color: textColor,
              fill: {
                color: isHeader ? COLORS.navy : rowIndex % 2 === 1 ? COLORS.white : COLORS.pale,
              },
              align: isNum ? ("right" as const) : ("left" as const),
              valign: "middle" as const,
            },
          };
        }),
      );

      slide.addTable(tableRows, {
        x: 0.7,
        y: 1.6,
        w: totalW,
        h: Math.min(5.1, (pageRows.length + 1) * 0.4),
        colW,
        rowH: 0.4,
        border: { type: "solid", color: COLORS.line, pt: 0.5 },
        margin: [0.06, 0.1, 0.06, 0.1],
        fontFace: "Aptos",
        fontSize: headers.length >= 6 ? 9.5 : 10.5,
      });
    }
  }

  if (options.includeAssistantDataset)
    addDataSlides(
      "Assistant métier",
      ["Sévérité", "Titre", "Contrôle"],
      options.insights.map((row) => [row.severity, row.title, row.body]),
    );

  if (options.hasOverviewSection("revenueGroups")) {
    const slide = addSlide("Groupes métier", "Visualisation & Performance");
    if (options.revenueGroupRows.length) {
      slide.addChart(
        deck.ChartType.bar,
        [
          {
            name: "Transactions Totales",
            labels: options.revenueGroupRows.map((row) => row.group),
            values: options.revenueGroupRows.map((row) => row.total),
          },
          {
            name: "Transactions Réussies",
            labels: options.revenueGroupRows.map((row) => row.group),
            values: options.revenueGroupRows.map((row) => row.success),
          },
        ],
        {
          x: 0.7,
          y: 1.6,
          w: 6.5,
          h: 5.0,
          catAxisLabelFontSize: 9.5,
          valAxisLabelFontSize: 10,
          chartColors: [COLORS.indigo, COLORS.emerald],
          showLegend: true,
          showTitle: false,
          showValue: false,
        },
      );
      slide.addTable(
        [
          ["Groupe", "Total", "Réussies", "Taux %"],
          ...options.revenueGroupRows.map((r) => [
            r.group,
            number(r.total),
            number(r.success),
            `${r.successRate.toFixed(1)} %`,
          ]),
        ].map((row, idx) =>
          row.map((cell) => ({
            text: cell,
            options: {
              bold: idx === 0,
              color: idx === 0 ? COLORS.white : COLORS.ink,
              fill: { color: idx === 0 ? COLORS.navy : idx % 2 ? COLORS.pale : COLORS.white },
              align: idx > 0 && row.indexOf(cell) > 0 ? ("right" as const) : ("left" as const),
            },
          })),
        ),
        {
          x: 7.5,
          y: 1.6,
          w: 5.13,
          h: Math.min(4.8, (options.revenueGroupRows.length + 1) * 0.45),
          rowH: 0.4,
          border: { type: "solid", color: COLORS.line, pt: 0.5 },
          fontSize: 10,
          fontFace: "Aptos",
        },
      );
    }
  }

  if (options.includeCanalDataset) {
    const slide = addSlide("Performance par canal", "Visualisation & Répartition");
    if (options.canals.length) {
      slide.addChart(
        deck.ChartType.bar,
        [
          {
            name: "Transactions Totales",
            labels: options.canals.slice(0, 6).map((row) => row.label),
            values: options.canals.slice(0, 6).map((row) => row.total),
          },
          {
            name: "Transactions Réussies",
            labels: options.canals.slice(0, 6).map((row) => row.label),
            values: options.canals.slice(0, 6).map((row) => row.success),
          },
        ],
        {
          x: 0.7,
          y: 1.6,
          w: 6.8,
          h: 5.0,
          catAxisLabelFontSize: 8.5,
          valAxisLabelFontSize: 10,
          chartColors: [COLORS.indigo, COLORS.emerald],
          showLegend: true,
          showTitle: false,
          showValue: false,
        },
      );
      slide.addChart(
        deck.ChartType.doughnut,
        [
          {
            name: "Part de flux",
            labels: options.canals.slice(0, 6).map((row) => row.label),
            values: options.canals.slice(0, 6).map((row) => row.share),
          },
        ],
        {
          x: 7.8,
          y: 1.6,
          w: 4.83,
          h: 5.0,
          showLegend: true,
          legendFontSize: 8.5,
          legendPos: "b",
          holeSize: 55,
        },
      );
    }
  }

  const vfp = options.includeCanalDataset
    ? options.canals.find((canal) => canal.key === "voucher_for_payment")
    : undefined;
  if (vfp) {
    const slide = addSlide(
      `${SPEC_CATEGORY_LABELS.voucherForPayment} — Annulations`,
      "Statuts métier",
    );
    slide.addTable(
      [
        ["Motif", "Occurrences"],
        ["Annulation suite génération", number(vfp.annulationGeneration ?? 0)],
        ["Annulation suite Redemption", number(vfp.annulationRedemption ?? 0)],
      ].map((row) => row.map((text) => ({ text }))),
      {
        x: 0.7,
        y: 1.7,
        w: 11.93,
        h: 1.8,
        colW: [8, 3.93],
        rowH: 0.6,
        border: { type: "solid", color: COLORS.line, pt: 0.5 },
        fontFace: "Aptos",
        fontSize: 16,
      },
    );
  }

  if (options.includeStatusDataset) {
    const slide = addSlide("Répartition par statut", "Visualisation");
    if (options.statusData.length) {
      const statusColors = options.statusData.map((s) => {
        const u = s.status.toUpperCase();
        if (u.includes("SUCC")) return COLORS.emerald;
        if (u.includes("ECHEC") || u.includes("DECLINED")) return COLORS.rose;
        if (u.includes("INST") || u.includes("PENDING")) return COLORS.amber;
        return COLORS.indigo;
      });
      slide.addChart(
        deck.ChartType.doughnut,
        [
          {
            name: "Transactions",
            labels: options.statusData.map((s) => s.status),
            values: options.statusData.map((s) => s.count),
          },
        ],
        {
          x: 0.7,
          y: 1.6,
          w: 6.2,
          h: 5.0,
          chartColors: statusColors,
          showLegend: true,
          legendFontSize: 9,
          legendPos: "b",
          holeSize: 50,
        },
      );
      slide.addTable(
        [
          ["Statut", "Transactions", "Montant (TND)"],
          ...options.statusData.map((s) => [s.status, number(s.count), s.amount.toFixed(3)]),
        ].map((row, idx) =>
          row.map((cell) => ({
            text: cell,
            options: {
              bold: idx === 0,
              color: idx === 0 ? COLORS.white : COLORS.ink,
              fill: { color: idx === 0 ? COLORS.navy : idx % 2 ? COLORS.pale : COLORS.white },
              align: idx > 0 && row.indexOf(cell) > 0 ? ("right" as const) : ("left" as const),
            },
          })),
        ),
        {
          x: 7.2,
          y: 1.6,
          w: 5.43,
          h: Math.min(4.8, (options.statusData.length + 1) * 0.45),
          rowH: 0.4,
          border: { type: "solid", color: COLORS.line, pt: 0.5 },
          fontSize: 10,
          fontFace: "Aptos",
        },
      );
    }
  }

  if (options.inclOperators)
    addDataSlides(
      "Comptes et opérateurs",
      ["Compte", "Type", "Total", "Réussies", "Taux %"],
      options.operators.map((row) => [
        row.operator,
        row.accountType,
        number(row.total),
        number(row.success),
        `${row.successRate.toFixed(1)} %`,
      ]),
    );

  if (options.inclRegions)
    addDataSlides(
      "Répartition régionale",
      ["Région", "Total", "Réussies", "Montant (TND)"],
      options.regions.map((row) => [
        row.region,
        number(row.total),
        number(row.success),
        row.amount.toFixed(3),
      ]),
    );

  if (options.includeHourlyDataset) {
    const slide = addSlide("Activité horaire", "Visualisation des flux");
    if (options.hourly.length) {
      slide.addChart(
        deck.ChartType.bar,
        [
          {
            name: "Transactions Totales",
            labels: options.hourly.map((row) => `${String(row.hour).padStart(2, "0")}:00`),
            values: options.hourly.map((row) => row.total),
          },
          {
            name: "Transactions Réussies",
            labels: options.hourly.map((row) => `${String(row.hour).padStart(2, "0")}:00`),
            values: options.hourly.map((row) => row.success),
          },
        ],
        {
          x: 0.7,
          y: 1.6,
          w: 11.93,
          h: 5.0,
          catAxisLabelFontSize: 9,
          valAxisLabelFontSize: 10,
          chartColors: [COLORS.indigo, COLORS.emerald],
          showLegend: true,
          showTitle: false,
          showValue: false,
        },
      );
    }
  }

  if (options.dailyTrend.length) {
    const slide = addSlide("Tendance quotidienne", "Visualisation chronologique");
    slide.addChart(
      deck.ChartType.line,
      [
        {
          name: "Transactions Totales",
          labels: options.dailyTrend.map((row) => row.day),
          values: options.dailyTrend.map((row) => row.total),
        },
        {
          name: "Transactions Réussies",
          labels: options.dailyTrend.map((row) => row.day),
          values: options.dailyTrend.map((row) => row.success),
        },
      ],
      {
        x: 0.7,
        y: 1.6,
        w: 11.93,
        h: 5.0,
        catAxisLabelFontSize: 8.5,
        valAxisLabelFontSize: 10,
        chartColors: [COLORS.indigo, COLORS.emerald],
        showLegend: true,
        showTitle: false,
        showValue: false,
      },
    );
  }

  const output = await deck.write({ outputType: "arraybuffer" });
  if (options.download === false) return output as ArrayBuffer;
  await saveBytes(
    output as ArrayBuffer,
    `telecom_report_${options.reportDate}.pptx`,
    "pptx",
    captureTelecomExport(options),
  );
}
