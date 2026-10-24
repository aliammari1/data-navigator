export type BlankOfficeKind = "xlsx" | "docx" | "pptx";

const MIME: Record<BlankOfficeKind, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function dataUrl(bytes: Uint8Array, kind: BlankOfficeKind): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:${MIME[kind]};base64,${btoa(binary)}`;
}

export interface OfficeTemplate {
  id: string;
  kind: BlankOfficeKind;
  title: string;
  description: string;
  badge?: string;
  suggestedName: string;
  generate: () => Promise<{ name: string; bytes: Uint8Array; dataUrl: string }>;
}

async function generateBlankXlsx(): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  const excelMod = await import("exceljs");
  const ExcelJS = excelMod.default || excelMod;
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Feuille1");
  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  return { name: "Sans titre.xlsx", bytes, dataUrl: dataUrl(bytes, "xlsx") };
}

async function generateBudgetXlsx(): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  const excelMod = await import("exceljs");
  const ExcelJS = excelMod.default || excelMod;
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Budget & Trésorerie 2026");

  ws.columns = [
    { header: "Poste de dépense", key: "item", width: 28 },
    { header: "Budget Prévu (TND)", key: "planned", width: 22 },
    { header: "Réalisé (TND)", key: "actual", width: 22 },
    { header: "Écart (TND)", key: "variance", width: 20 },
    { header: "% Réalisation", key: "pct", width: 18 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F766E" }, // Teal 700
  };
  headerRow.height = 24;

  const data = [
    { item: "Infrastructure Réseau & Serveurs", planned: 120000, actual: 114500 },
    { item: "Campagnes Marketing & Canaux", planned: 45000, actual: 48200 },
    { item: "Maintenance Logicielle & Licences", planned: 30000, actual: 29500 },
    { item: "Support Client & Opérations", planned: 55000, actual: 52000 },
    { item: "Frais Généraux & Administration", planned: 25000, actual: 24800 },
  ];

  data.forEach((row, idx) => {
    const rowNum = idx + 2;
    ws.addRow({
      item: row.item,
      planned: row.planned,
      actual: row.actual,
      variance: { formula: `C${rowNum}-B${rowNum}` },
      pct: { formula: `C${rowNum}/B${rowNum}` },
    });
  });

  const totalRowNum = data.length + 2;
  const totalRow = ws.addRow({
    item: "TOTAL GÉNÉRAL",
    planned: { formula: `SUM(B2:B${totalRowNum - 1})` },
    actual: { formula: `SUM(C2:C${totalRowNum - 1})` },
    variance: { formula: `C${totalRowNum}-B${totalRowNum}` },
    pct: { formula: `C${totalRowNum}/B${totalRowNum}` },
  });
  totalRow.font = { bold: true };
  totalRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF0FDFA" }, // Teal 50
  };

  // Format currency and percentage columns
  for (let r = 2; r <= totalRowNum; r++) {
    ws.getCell(`B${r}`).numFmt = '#,##0.00 "TND"';
    ws.getCell(`C${r}`).numFmt = '#,##0.00 "TND"';
    ws.getCell(`D${r}`).numFmt = '#,##0.00 "TND"';
    ws.getCell(`E${r}`).numFmt = "0.0%";
  }

  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  return { name: "Budget_Previsionnel_2026.xlsx", bytes, dataUrl: dataUrl(bytes, "xlsx") };
}

async function generateTelecomXlsx(): Promise<{
  name: string;
  bytes: Uint8Array;
  dataUrl: string;
}> {
  const excelMod = await import("exceljs");
  const ExcelJS = excelMod.default || excelMod;
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Performance Télécom");

  ws.columns = [
    { header: "Canal de Distribution", key: "channel", width: 28 },
    { header: "Volume Transactions", key: "volume", width: 22 },
    { header: "Chiffre d'Affaires (TND)", key: "revenue", width: 24 },
    { header: "Ticket Moyen (TND)", key: "avgTicket", width: 20 },
    { header: "Taux de Succès", key: "successRate", width: 18 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1D4ED8" }, // Blue 700
  };
  headerRow.height = 24;

  const data = [
    { channel: "Recharge Convergente", volume: 452000, revenue: 2260000, successRate: 0.982 },
    { channel: "Transfert de Solde", volume: 310500, revenue: 1552500, successRate: 0.965 },
    {
      channel: "Paiement Factures (Bornes/Web)",
      volume: 88400,
      revenue: 4420000,
      successRate: 0.991,
    },
    { channel: "Forfaits Data & Sabba", volume: 142000, revenue: 1136000, successRate: 0.974 },
  ];

  data.forEach((row, idx) => {
    const rowNum = idx + 2;
    ws.addRow({
      channel: row.channel,
      volume: row.volume,
      revenue: row.revenue,
      avgTicket: { formula: `C${rowNum}/B${rowNum}` },
      successRate: row.successRate,
    });
  });

  const totalRowNum = data.length + 2;
  const totalRow = ws.addRow({
    channel: "TOTAL & MOYENNE",
    volume: { formula: `SUM(B2:B${totalRowNum - 1})` },
    revenue: { formula: `SUM(C2:C${totalRowNum - 1})` },
    avgTicket: { formula: `C${totalRowNum}/B${totalRowNum}` },
    successRate: { formula: `AVERAGE(E2:E${totalRowNum - 1})` },
  });
  totalRow.font = { bold: true };
  totalRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFF6FF" }, // Blue 50
  };

  for (let r = 2; r <= totalRowNum; r++) {
    ws.getCell(`B${r}`).numFmt = "#,##0";
    ws.getCell(`C${r}`).numFmt = '#,##0.00 "TND"';
    ws.getCell(`D${r}`).numFmt = '#,##0.00 "TND"';
    ws.getCell(`E${r}`).numFmt = "0.0%";
  }

  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  return { name: "Pilotage_Transactions_Telecom.xlsx", bytes, dataUrl: dataUrl(bytes, "xlsx") };
}

async function generateBlankDocx(): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  const { Document, Packer, Paragraph, TextRun } = await import("docx");
  const document = new Document({
    creator: "Data Navigator",
    sections: [{ children: [new Paragraph({ children: [new TextRun(" ")] })] }],
  });
  const bytes = new Uint8Array(await Packer.toArrayBuffer(document));
  return { name: "Sans titre.docx", bytes, dataUrl: dataUrl(bytes, "docx") };
}

async function generateExecutiveDocx(): Promise<{
  name: string;
  bytes: Uint8Array;
  dataUrl: string;
}> {
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    HeadingLevel,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
  } = await import("docx");

  const doc = new Document({
    creator: "Data Navigator",
    sections: [
      {
        children: [
          new Paragraph({
            text: "Rapport d'Activité Exécutif",
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "Période d'analyse : Année en cours | Direction Générale & Opérations",
                italics: true,
                color: "555555",
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
          }),
          new Paragraph({
            text: "1. Synthèse Globale",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 150 },
          }),
          new Paragraph({
            children: [
              new TextRun(
                "Le présent rapport synthétise les performances opérationnelles et transactionnelles observées sur le réseau. L'ensemble des flux a maintenu une disponibilité optimale de 99.8% avec un volume global en progression soutenue sur les canaux numériques et convergents.",
              ),
            ],
            spacing: { after: 250 },
          }),
          new Paragraph({
            text: "2. Indicateurs Clés de Performance",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 150 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: "Indicateur", bold: true })],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Cible", bold: true })] }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Réalisé", bold: true })] }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Statut", bold: true })] }),
                    ],
                  }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph("Taux de succès transactions")] }),
                  new TableCell({ children: [new Paragraph("≥ 97.0%")] }),
                  new TableCell({ children: [new Paragraph("98.4%")] }),
                  new TableCell({ children: [new Paragraph("Conforme")] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph("Temps moyen de traitement")] }),
                  new TableCell({ children: [new Paragraph("< 800 ms")] }),
                  new TableCell({ children: [new Paragraph("540 ms")] }),
                  new TableCell({ children: [new Paragraph("Excellent")] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph("Disponibilité passerelles")] }),
                  new TableCell({ children: [new Paragraph("99.9%")] }),
                  new TableCell({ children: [new Paragraph("99.85%")] }),
                  new TableCell({ children: [new Paragraph("Conforme")] }),
                ],
              }),
            ],
          }),
          new Paragraph({
            text: "3. Recommandations et Plan d'Action",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 150 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "• Renforcement des capacités de traitement lors des heures de pointe (18h-21h).\n",
              }),
              new TextRun({
                text: "• Poursuite de la migration des abonnés vers les solutions de paiement dématérialisées.\n",
              }),
              new TextRun({
                text: "• Monitoring continu des anomalies transactionnelles via le copilote IA Moudir.\n",
              }),
            ],
            spacing: { after: 200 },
          }),
        ],
      },
    ],
  });

  const bytes = new Uint8Array(await Packer.toArrayBuffer(doc));
  return { name: "Rapport_Executif_Direction.docx", bytes, dataUrl: dataUrl(bytes, "docx") };
}

async function generateMeetingDocx(): Promise<{
  name: string;
  bytes: Uint8Array;
  dataUrl: string;
}> {
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    HeadingLevel,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
  } = await import("docx");

  const doc = new Document({
    creator: "Data Navigator",
    sections: [
      {
        children: [
          new Paragraph({
            text: "Compte-Rendu de Réunion Stratégique",
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: "Date / Heure", bold: true })],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [new Paragraph(new Date().toLocaleDateString("fr-FR"))],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Lieu", bold: true })] }),
                    ],
                  }),
                  new TableCell({ children: [new Paragraph("Salle de Direction & Visio")] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Animateur", bold: true })] }),
                    ],
                  }),
                  new TableCell({ children: [new Paragraph("Chef de Projet")] }),
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: "Participants", bold: true })],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [new Paragraph("Équipe Produit, Direction Technique, Métier")],
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({
            text: "Ordre du Jour",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 150 },
          }),
          new Paragraph({
            children: [
              new TextRun("1. Revue des métriques opérationnelles du mois écoulé\n"),
              new TextRun("2. Validation des jalons de la nouvelle roadmap produit\n"),
              new TextRun("3. Attribution des responsabilités et plan d'exécution"),
            ],
            spacing: { after: 200 },
          }),
          new Paragraph({
            text: "Décisions Actées & Plan d'Action",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 150 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Action", bold: true })] }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: "Responsable", bold: true })],
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Échéance", bold: true })] }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ children: [new TextRun({ text: "Priorité", bold: true })] }),
                    ],
                  }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph("Finaliser le modèle budgétaire")] }),
                  new TableCell({ children: [new Paragraph("Finance")] }),
                  new TableCell({ children: [new Paragraph("Fin de semaine")] }),
                  new TableCell({ children: [new Paragraph("Haute")] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({
                    children: [new Paragraph("Déployer le suivi temps-réel Moudir")],
                  }),
                  new TableCell({ children: [new Paragraph("Tech")] }),
                  new TableCell({ children: [new Paragraph("Mois M+1")] }),
                  new TableCell({ children: [new Paragraph("Critique")] }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const bytes = new Uint8Array(await Packer.toArrayBuffer(doc));
  return { name: "Compte_Rendu_Reunion.docx", bytes, dataUrl: dataUrl(bytes, "docx") };
}

async function generateBlankPptx(): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "Data Navigator";
  const slide = deck.addSlide();
  slide.addText(" ", { x: 0.8, y: 0.8, w: 11.7, h: 1.1, fontSize: 28 });
  const bytes = new Uint8Array((await deck.write({ outputType: "arraybuffer" })) as ArrayBuffer);
  return { name: "Sans titre.pptx", bytes, dataUrl: dataUrl(bytes, "pptx") };
}

async function generateStrategicPptx(): Promise<{
  name: string;
  bytes: Uint8Array;
  dataUrl: string;
}> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "Data Navigator";

  // Slide 1: Cover
  const s1 = deck.addSlide();
  s1.bkgd = "0F172A"; // Slate 900
  s1.addText("Revue Stratégique & Performance", {
    x: 1.0,
    y: 2.2,
    w: 11.3,
    h: 1.5,
    fontSize: 38,
    bold: true,
    color: "FFFFFF",
    align: "left",
  });
  s1.addText("Orientations Opérationnelles, Indicateurs Clés & Feuille de Route", {
    x: 1.0,
    y: 3.8,
    w: 11.3,
    h: 0.8,
    fontSize: 18,
    color: "94A3B8",
    align: "left",
  });
  s1.addText("Data Navigator · Direction Générale", {
    x: 1.0,
    y: 5.8,
    w: 11.3,
    h: 0.5,
    fontSize: 12,
    color: "64748B",
  });

  // Slide 2: Highlights
  const s2 = deck.addSlide();
  s2.bkgd = "F8FAFC";
  s2.addText("Faits Saillants & Synthèse Exécutive", {
    x: 0.8,
    y: 0.8,
    w: 11.7,
    h: 0.8,
    fontSize: 26,
    bold: true,
    color: "0F172A",
  });
  s2.addText(
    "• Croissance soutenue du volume de transactions sur les canaux digitaux (+14% vs N-1).\n" +
      "• Excellente stabilité des passerelles de paiement avec un taux de réussite moyen de 98.4%.\n" +
      "• Temps de réponse moyen maintenu sous le seuil contractuel de 600 ms.\n" +
      "• Réduction de 32% des incidents transactionnels grâce au monitoring proactif.",
    {
      x: 0.8,
      y: 2.0,
      w: 11.7,
      h: 4.2,
      fontSize: 18,
      color: "334155",
      lineSpacing: 32,
    },
  );

  // Slide 3: KPI Metrics
  const s3 = deck.addSlide();
  s3.bkgd = "F8FAFC";
  s3.addText("Indicateurs Clés de Succès", {
    x: 0.8,
    y: 0.8,
    w: 11.7,
    h: 0.8,
    fontSize: 26,
    bold: true,
    color: "0F172A",
  });

  const cards = [
    { title: "Volume Global", val: "10.4 M", sub: "Transactions traitées" },
    { title: "Taux Réussite", val: "98.4 %", sub: "Moyenne tous canaux" },
    { title: "Temps Traitement", val: "540 ms", sub: "Latence médiane" },
  ];
  cards.forEach((card, idx) => {
    const x = 0.8 + idx * 4.0;
    s3.addText(card.title, {
      x,
      y: 2.2,
      w: 3.6,
      h: 0.5,
      fontSize: 14,
      color: "64748B",
      bold: true,
      align: "center",
    });
    s3.addText(card.val, {
      x,
      y: 2.8,
      w: 3.6,
      h: 1.0,
      fontSize: 36,
      bold: true,
      color: "0F766E",
      align: "center",
    });
    s3.addText(card.sub, {
      x,
      y: 3.9,
      w: 3.6,
      h: 0.5,
      fontSize: 12,
      color: "94A3B8",
      align: "center",
    });
  });

  // Slide 4: Roadmap
  const s4 = deck.addSlide();
  s4.bkgd = "F8FAFC";
  s4.addText("Feuille de Route & Prochaines Étapes", {
    x: 0.8,
    y: 0.8,
    w: 11.7,
    h: 0.8,
    fontSize: 26,
    bold: true,
    color: "0F172A",
  });
  s4.addText(
    "Phase 1 : Optimisation des flux data haute vélocité (Q1)\n" +
      "Phase 2 : Déploiement de l'analyse prédictive et alertes Moudir (Q2)\n" +
      "Phase 3 : Intégration unifiée des canaux mobiles et bornes (Q3-Q4)",
    {
      x: 0.8,
      y: 2.2,
      w: 11.7,
      h: 3.8,
      fontSize: 18,
      color: "334155",
      lineSpacing: 34,
    },
  );

  const bytes = new Uint8Array((await deck.write({ outputType: "arraybuffer" })) as ArrayBuffer);
  return { name: "Presentation_Strategique_Telecom.pptx", bytes, dataUrl: dataUrl(bytes, "pptx") };
}

export const OFFICE_TEMPLATES: Record<BlankOfficeKind, OfficeTemplate[]> = {
  xlsx: [
    {
      id: "xlsx-blank",
      kind: "xlsx",
      title: "Classeur vierge",
      description: "Grille de calcul vide pour vos analyses et tableaux libres.",
      badge: "Standard",
      suggestedName: "Sans titre.xlsx",
      generate: generateBlankXlsx,
    },
    {
      id: "xlsx-budget",
      kind: "xlsx",
      title: "Budget & Trésorerie",
      description:
        "Modèle financier complet avec postes de coûts, écarts et formules automatiques.",
      badge: "Finance",
      suggestedName: "Budget_Previsionnel_2026.xlsx",
      generate: generateBudgetXlsx,
    },
    {
      id: "xlsx-telecom",
      kind: "xlsx",
      title: "Pilotage Performance Télécom",
      description:
        "Tableau de suivi des flux de transactions, volumes, chiffre d'affaires et tickets moyens.",
      badge: "Télécom",
      suggestedName: "Pilotage_Transactions_Telecom.xlsx",
      generate: generateTelecomXlsx,
    },
  ],
  docx: [
    {
      id: "docx-blank",
      kind: "docx",
      title: "Document vierge",
      description: "Page blanche pour rédiger sans contrainte.",
      badge: "Standard",
      suggestedName: "Sans titre.docx",
      generate: generateBlankDocx,
    },
    {
      id: "docx-executive",
      kind: "docx",
      title: "Rapport d'Activité Exécutif",
      description:
        "Structure de direction : Synthèse, tableau d'indicateurs cibles vs réalisés et recommandations.",
      badge: "Direction",
      suggestedName: "Rapport_Executif_Direction.docx",
      generate: generateExecutiveDocx,
    },
    {
      id: "docx-meeting",
      kind: "docx",
      title: "Compte-Rendu de Réunion",
      description:
        "Format structuré : Ordre du jour, participants, décisions actées et tableau d'actions.",
      badge: "Organisation",
      suggestedName: "Compte_Rendu_Reunion.docx",
      generate: generateMeetingDocx,
    },
  ],
  pptx: [
    {
      id: "pptx-blank",
      kind: "pptx",
      title: "Présentation vierge",
      description: "Diapositive vide prête pour vos créations.",
      badge: "Standard",
      suggestedName: "Sans titre.pptx",
      generate: generateBlankPptx,
    },
    {
      id: "pptx-strategic",
      kind: "pptx",
      title: "Présentation Stratégique",
      description:
        "4 diapositives professionnelles : Titre élégant, Faits saillants, Cartes KPI et Feuille de route.",
      badge: "Direction",
      suggestedName: "Presentation_Strategique_Telecom.pptx",
      generate: generateStrategicPptx,
    },
  ],
};

/** Create a real Office file with the minimum content needed by the built-in editor. */
export async function createBlankOfficeFile(
  kind: BlankOfficeKind,
): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  const blankTemplate = OFFICE_TEMPLATES[kind]?.[0];
  if (blankTemplate) {
    return blankTemplate.generate();
  }
  return generateBlankXlsx();
}

/** Create an Office file from a specific template. */
export async function createOfficeTemplateFile(
  templateId: string,
): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  for (const list of Object.values(OFFICE_TEMPLATES)) {
    const found = list.find((t) => t.id === templateId);
    if (found) {
      return found.generate();
    }
  }
  throw new Error(`Modèle introuvable : ${templateId}`);
}
