/**
 * Exporter for Moudir Local Copilot Responses into Native Desktop Office Files.
 * Generates .xlsx, .pptx, or .docx files directly on the desktop workspace.
 */

import { requireMoudirChatHostPort } from "../services/host.js";

export type OfficeExportFormat = "xlsx" | "pptx" | "docx" | "pdf" | "html";

export interface ParsedMarkdownTable {
  headers: string[];
  rows: string[][];
}

export function parseMarkdownTable(text: string): ParsedMarkdownTable | null {
  const lines = text.split("\n").map((l) => l.trim());
  let tableStartIndex = -1;

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1];
    if (
      line.startsWith("|") &&
      line.endsWith("|") &&
      nextLine.startsWith("|") &&
      nextLine.includes("---")
    ) {
      tableStartIndex = i;
      break;
    }
  }

  if (tableStartIndex === -1) return null;

  const rawHeaders = lines[tableStartIndex]
    .split("|")
    .map((c) => c.trim())
    .filter(Boolean);

  const rows: string[][] = [];
  for (let i = tableStartIndex + 2; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("|") || !line.endsWith("|")) break;
    const cols = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length > 0) {
      rows.push(cols);
    }
  }

  if (rawHeaders.length === 0 || rows.length === 0) return null;
  return { headers: rawHeaders, rows };
}

export function parseBulletsAndHeadings(text: string): {
  title: string;
  bullets: string[];
  paragraphs: string[];
} {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  let title = "Synthèse Moudir Copilot";
  const bullets: string[] = [];
  const paragraphs: string[] = [];

  for (const line of lines) {
    if (line.startsWith("# ") || line.startsWith("## ")) {
      title = line
        .replace(/^#+\s*/, "")
        .replace(/[*_]/g, "")
        .trim();
    } else if (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")) {
      bullets.push(
        line
          .replace(/^[-*•]\s*/, "")
          .replace(/[*_]/g, "")
          .trim(),
      );
    } else if (!line.startsWith("|") && !line.startsWith("```")) {
      paragraphs.push(line.replace(/[*_]/g, "").trim());
    }
  }

  return { title, bullets, paragraphs };
}

export async function exportMoudirToOffice({
  text,
  format,
  customTitle,
}: {
  text: string;
  format: OfficeExportFormat;
  customTitle?: string;
}): Promise<{ fileId: string; name: string }> {
  const table = parseMarkdownTable(text);
  const { title: extractedTitle, bullets, paragraphs } = parseBulletsAndHeadings(text);
  const baseTitle = customTitle || extractedTitle || "Analyse_Moudir";
  const cleanTitle =
    baseTitle.replace(/[^a-zA-Z0-9_\u00C0-\u017F\s-]/g, "").trim() || "Analyse_Moudir";
  const timestamp = new Date().toISOString().slice(0, 10);

  let fileName = "";
  let bytes: Uint8Array = new Uint8Array();

  if (format === "xlsx") {
    fileName = `${cleanTitle}_${timestamp}.xlsx`;
    const excelMod = await import("exceljs");
    const ExcelJS = excelMod.default || excelMod;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Données Moudir");

    if (table) {
      sheet.columns = table.headers.map((h, i) => ({
        header: h,
        key: `col_${i}`,
        width: Math.max(h.length + 5, 16),
      }));

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F766E" }, // Teal 700
      };
      headerRow.height = 24;

      table.rows.forEach((r, idx) => {
        const rowData: Record<string, string | number> = {};
        r.forEach((val, colIdx) => {
          const num = Number(val.replace(/,/g, ".").replace(/\s/g, ""));
          rowData[`col_${colIdx}`] = !isNaN(num) && val !== "" ? num : val;
        });
        const added = sheet.addRow(rowData);
        if (idx % 2 === 1) {
          added.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" },
          };
        }
      });
    } else {
      sheet.columns = [
        { header: "Catégorie", key: "cat", width: 25 },
        { header: "Détail / Observation", key: "val", width: 50 },
      ];
      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1E293B" },
      };

      bullets.forEach((b, i) => {
        sheet.addRow({ cat: `Point ${i + 1}`, val: b });
      });
      paragraphs.forEach((p, i) => {
        sheet.addRow({ cat: `Observation ${i + 1}`, val: p });
      });
    }

    bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  } else if (format === "pptx") {
    fileName = `${cleanTitle}_${timestamp}.pptx`;
    const pptxMod = await import("pptxgenjs");
    const pptxgen = pptxMod.default || pptxMod;
    const deck = new (
      pptxgen as unknown as new () => {
        layout: string;
        addSlide: () => {
          bkgd: string;
          addText: (t: string, o: Record<string, unknown>) => void;
        };
        write: (o: { outputType: string }) => Promise<ArrayBuffer>;
      }
    )();

    deck.layout = "LAYOUT_16x9";

    // Slide 1: Cover
    const s1 = deck.addSlide();
    s1.bkgd = "0F172A";
    s1.addText(cleanTitle, {
      x: 1.0,
      y: 2.2,
      w: 11.3,
      h: 1.5,
      fontSize: 34,
      bold: true,
      color: "FFFFFF",
    });
    s1.addText(`Généré par Moudir Copilot · ${new Date().toLocaleDateString("fr-FR")}`, {
      x: 1.0,
      y: 3.8,
      w: 11.3,
      h: 0.6,
      fontSize: 16,
      color: "94A3B8",
    });

    // Slide 2: Points Clés & Analyse
    const s2 = deck.addSlide();
    s2.bkgd = "F8FAFC";
    s2.addText("Synthèse des Résultats & Analyse", {
      x: 0.8,
      y: 0.8,
      w: 11.7,
      h: 0.8,
      fontSize: 24,
      bold: true,
      color: "0F172A",
    });

    const bulletText =
      bullets.length > 0
        ? bullets.map((b) => `• ${b}`).join("\n\n")
        : paragraphs
            .slice(0, 4)
            .map((p) => `• ${p}`)
            .join("\n\n");

    s2.addText(bulletText || "• Analyse réalisée avec succès par Moudir Copilot.", {
      x: 0.8,
      y: 1.8,
      w: 11.7,
      h: 4.8,
      fontSize: 16,
      color: "334155",
      lineSpacing: 28,
    });

    bytes = new Uint8Array((await deck.write({ outputType: "arraybuffer" })) as ArrayBuffer);
  } else if (format === "docx") {
    // DOCX
    fileName = `${cleanTitle}_${timestamp}.docx`;
    const docx = await import("docx");
    const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = docx;

    const children: Array<InstanceType<typeof Paragraph>> = [
      new Paragraph({
        text: cleanTitle,
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `Rapport Moudir Copilot — ${new Date().toLocaleDateString("fr-FR")}`,
            italics: true,
            color: "64748B",
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
      }),
    ];

    if (paragraphs.length > 0) {
      children.push(
        new Paragraph({
          text: "1. Résumé Analytique",
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 150 },
        }),
      );
      paragraphs.forEach((p) => {
        children.push(
          new Paragraph({
            text: p,
            spacing: { after: 150 },
          }),
        );
      });
    }

    if (bullets.length > 0) {
      children.push(
        new Paragraph({
          text: "2. Points Clés & Actions Recommandées",
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 150 },
        }),
      );
      bullets.forEach((b) => {
        children.push(
          new Paragraph({
            text: `• ${b}`,
            spacing: { after: 100 },
          }),
        );
      });
    }

    const doc = new Document({
      creator: "Data Navigator Moudir Copilot",
      sections: [{ children }],
    });

    bytes = new Uint8Array(await Packer.toArrayBuffer(doc));
  } else if (format === "pdf") {
    fileName = `${cleanTitle}_Synthese_${timestamp}.pdf`;
    const { default: jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    // Theme palette
    const NAVY = [15, 23, 42]; // Slate 900
    const TEAL = [15, 118, 110]; // Teal 700
    const TEXT_MAIN = [30, 41, 59]; // Slate 800
    const TEXT_MUTED = [100, 116, 139]; // Slate 500

    // Header banner
    doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.rect(0, 0, 210, 24, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("DATA NAVIGATOR — NOTE DE SYNTHÈSE EXÉCUTIVE", 14, 15);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Réf: DOC-MOU-${timestamp}`, 196, 15, { align: "right" });

    let currentY = 34;

    // Document Title
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(extractedTitle || "Note de Synthèse Moudir Copilot", 14, currentY);
    currentY += 8;

    // Subtitle / Date Strip
    doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Généré le ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} · Copilot Local Moudir · Confidentiel`,
      14,
      currentY,
    );
    currentY += 8;

    // Divider
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(14, currentY, 196, currentY);
    currentY += 8;

    // Executive Overview Section
    if (paragraphs.length > 0) {
      doc.setTextColor(TEAL[0], TEAL[1], TEAL[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("1. Synthèse Exécutive", 14, currentY);
      currentY += 6;

      doc.setTextColor(TEXT_MAIN[0], TEXT_MAIN[1], TEXT_MAIN[2]);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);

      paragraphs.slice(0, 6).forEach((p) => {
        const splitText = doc.splitTextToSize(p, 182);
        doc.text(splitText, 14, currentY);
        currentY += splitText.length * 5 + 3;
      });
      currentY += 4;
    }

    // Key Action Items / Findings
    if (bullets.length > 0) {
      doc.setTextColor(TEAL[0], TEAL[1], TEAL[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("2. Points Clés & Actions Recommandées", 14, currentY);
      currentY += 6;

      doc.setTextColor(TEXT_MAIN[0], TEXT_MAIN[1], TEXT_MAIN[2]);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);

      bullets.slice(0, 10).forEach((b) => {
        const bulletText = `•  ${b}`;
        const splitText = doc.splitTextToSize(bulletText, 182);
        doc.text(splitText, 14, currentY);
        currentY += splitText.length * 5 + 2;
      });
      currentY += 4;
    }

    // Tabular Data
    if (table) {
      doc.setTextColor(TEAL[0], TEAL[1], TEAL[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("3. Données & Tableaux Récapitulatifs", 14, currentY);
      currentY += 4;

      autoTable(doc, {
        startY: currentY,
        head: [table.headers],
        body: table.rows,
        theme: "striped",
        headStyles: {
          fillColor: [15, 118, 110],
          textColor: 255,
          fontStyle: "bold",
          fontSize: 9,
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [30, 41, 59],
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        margin: { left: 14, right: 14 },
      });
    }

    // Footer on all pages
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
      doc.line(14, 282, 196, 282);
      doc.text("Data Navigator — Moudir Local Copilot", 14, 287);
      doc.text(`Page ${i} / ${totalPages}`, 196, 287, { align: "right" });
    }

    bytes = new Uint8Array(doc.output("arraybuffer"));
  } else if (format === "html") {
    fileName = `${cleanTitle}_Synthese_${timestamp}.html`;
    const htmlContent = generateExecutiveHtmlBrief({
      title: extractedTitle || "Note de Synthèse Moudir Copilot",
      timestamp,
      paragraphs,
      bullets,
      table,
    });
    bytes = new TextEncoder().encode(htmlContent);
  }

  // Generate dataUrl
  let finalDataUrl = "";
  if (format === "xlsx" || format === "pptx" || format === "docx") {
    finalDataUrl = requireMoudirChatHostPort("officeExport").toDataUrl(bytes, format);
  } else if (format === "pdf") {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    finalDataUrl = `data:application/pdf;base64,${btoa(binary)}`;
  } else if (format === "html") {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    finalDataUrl = `data:text/html;base64,${btoa(binary)}`;
  }

  // Place the file in the host workspace (desktop + catalog visibility).
  const exportId = `moudir-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const fileId = requireMoudirChatHostPort("officeExport").placeExport({
    exportId,
    name: fileName,
    format,
    kind: format === "html" ? "report" : format,
    size: bytes.byteLength,
    dataUrl: finalDataUrl,
  });

  requireMoudirChatHostPort("environment").notify(
    "success",
    `Fichier « ${fileName} » créé sur le bureau et ouvert dans le Canvas`,
  );
  return { fileId, name: fileName };
}

export function generateExecutiveHtmlBrief({
  title,
  timestamp,
  paragraphs,
  bullets,
  table,
}: {
  title: string;
  timestamp: string;
  paragraphs: string[];
  bullets: string[];
  table: ParsedMarkdownTable | null;
}): string {
  const tableHtml = table
    ? `<div class="table-container">
        <table>
          <thead>
            <tr>${table.headers.map((h) => `<th>${h}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${table.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
      </div>`
    : "";

  const bulletsHtml =
    bullets.length > 0
      ? `<div class="section">
          <h2>2. Points Clés & Actions Recommandées</h2>
          <ul class="checklist">
            ${bullets.map((b) => `<li><span class="bullet-check">✓</span> ${b}</li>`).join("")}
          </ul>
        </div>`
      : "";

  const paragraphsHtml =
    paragraphs.length > 0
      ? `<div class="section">
          <h2>1. Synthèse Exécutive</h2>
          ${paragraphs.map((p) => `<p>${p}</p>`).join("")}
        </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8"/>
  <title>${title} — Note de Synthèse</title>
  <style>
    @page { size: A4 portrait; margin: 18mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6; margin: 0; padding: 24px; background: #fff; }
    .header-banner { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
    .header-tag { font-size: 11px; text-transform: uppercase; font-weight: 700; color: #0f766e; letter-spacing: 0.05em; }
    .header-ref { font-size: 11px; color: #64748b; font-family: monospace; }
    h1 { font-size: 24px; color: #0f172a; margin: 8px 0 4px 0; font-weight: 800; }
    .meta { font-size: 12px; color: #64748b; margin-bottom: 20px; }
    .section { margin-bottom: 24px; }
    h2 { font-size: 15px; color: #0f766e; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
    p { font-size: 13px; color: #334155; margin: 0 0 10px 0; }
    .checklist { list-style: none; padding: 0; margin: 0; }
    .checklist li { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; margin-bottom: 8px; }
    .bullet-check { color: #0f766e; font-weight: bold; flex-shrink: 0; }
    .table-container { margin-top: 14px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }
    th { background: #0f766e; color: #fff; padding: 8px 12px; font-weight: 600; }
    td { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) { background: #f8fafc; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header-banner">
    <div>
      <div class="header-tag">Data Navigator · Moudir Local Copilot</div>
      <h1>${title}</h1>
      <div class="meta">Généré le ${timestamp} · Note d'Analyse Exécutive Télécom</div>
    </div>
    <div class="header-ref">RÉF: MOUDIR-${timestamp}</div>
  </div>
  ${paragraphsHtml}
  ${bulletsHtml}
  ${table ? `<div class="section"><h2>3. Données & Tableaux Récapitulatifs</h2>${tableHtml}</div>` : ""}
  <div class="footer">
    <span>Data Navigator — Document Exécutif Synthétique</span>
    <span>Confidentiel & Diffusion Restreinte</span>
  </div>
</body>
</html>`;
}
