import { inflateRawSync } from "node:zlib";
import { buildHierarchicalCanalCsv, buildKpiCsv } from "@dn/telecom/domain/export-csv";
import { exportTelecomExcel } from "@dn/telecom/domain/export-excel";
import { exportTelecomPdf } from "@dn/telecom/domain/export-pdf";
import type * as Types from "@dn/telecom/domain/types";
import { saveBytes } from "@dn/visualization/ui";
import ExcelJS from "exceljs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/adapters/telecom/bind-host";
import { generateExecutivePresentation } from "@dn/ai-assistant/export";

// Mock toast and desktop store to avoid side effects during PDF export
// The host document saver is the canonical boundary every export writes through.
vi.mock("@dn/visualization/ui", async (importActual) => ({
  ...(await importActual<typeof import("@dn/visualization/ui")>()),
  saveBytes: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/core/stores/desktop-store", () => ({
  useDesktopStore: {
    getState: () => ({
      addDesktopFile: vi.fn().mockReturnValue("mock-file-id"),
      openApp: vi.fn(),
    }),
  },
}));

const mockKpi: Types.KPISummary = {
  totalTransactions: 2147380,
  successCount: 2091548,
  declinedCount: 55832,
  refundCount: 1200,
  instanceCount: 300,
  submittedCount: 0,
  successRate: 97.4,
  totalAmount: 45230150.75,
  avgAmount: 21.06,
  avgProcessingMs: 142,
  uniqueCustomers: 489200,
  peakHour: 14,
  topErrorCode: "ERR_TIMEOUT_ROUTING",
};

const mockKpiRows: [string, string | number][] = [
  ["Volume Total", "2 147 380"],
  ["Taux de Réussite", "97.40%"],
  ["Montant Total (TND)", "45 230 150.750"],
  ["Panier Moyen (TND)", "21.060"],
  ["Temps Moyen (ms)", "142"],
  ["Clients Uniques", "489 200"],
  ["Heure de Pointe", "14:00"],
];

const mockCanals: Types.CanalSummary[] = [
  {
    key: "bill_payment",
    label: "Paiement Facture",
    icon: () => null,
    color: "#3b82f6",
    bgColor: "rgba(59,130,246,0.1)",
    borderColor: "#3b82f6",
    total: 500000,
    success: 490000,
    declined: 10000,
    refund: 500,
    instance: 100,
    submitted: 0,
    amount: 15000000,
    successRate: 98.0,
    avgAmount: 30.0,
    share: 23.28,
  },
  {
    key: "voice_mobile_ttcash",
    label: "Recharge Mobile TTCash",
    icon: () => null,
    color: "#10b981",
    bgColor: "rgba(16,185,129,0.1)",
    borderColor: "#10b981",
    total: 800000,
    success: 780000,
    declined: 20000,
    refund: 200,
    instance: 50,
    submitted: 0,
    amount: 12000000,
    successRate: 97.5,
    avgAmount: 15.0,
    share: 37.25,
  },
];

const vfpCanal: Types.CanalSummary = {
  ...mockCanals[0],
  key: "voucher_for_payment",
  label: "Voucher For Payment",
  total: 40,
  success: 30,
  refund: 5,
  annulationGeneration: 3,
  annulationRedemption: 2,
};

const mockHourly: Types.HourlyRow[] = [
  {
    hour: 8,
    total: 50000,
    success: 49000,
    declined: 1000,
    amount: 1000000,
  },
  {
    hour: 14,
    total: 180000,
    success: 175000,
    declined: 5000,
    amount: 3800000,
  },
];

const mockStatus: Types.StatusRow[] = [
  {
    status: "SUCCESS",
    count: 2091548,
    amount: 44100000,
  },
  {
    status: "DECLINED",
    count: 55832,
    amount: 1130150.75,
  },
];

const mockRevenueGroups = [
  {
    group: "Bill Payment",
    total: 500000,
    success: 490000,
    amount: 15000000,
    successRate: 98.0,
  },
  {
    group: "Recharge",
    total: 800000,
    success: 780000,
    amount: 12000000,
    successRate: 97.5,
  },
];

const mockDeckBrief = {
  executiveSummary: "Performance transactionnelle stable avec volume global nominal.",
  keyFindings: [
    {
      title: "Pic de charge",
      summary: "Pic de volume observé à 14h.",
      bullets: ["180 000 transactions traitées", "Taux de succès de 97.2%"],
      risk: "medium" as const,
    },
    {
      title: "Canal Mobile TTCash dominant",
      summary: "Le canal mobile représente plus de 37% du volume total.",
      bullets: ["800 000 transactions", "Stabilité confirmée"],
      risk: "low" as const,
    },
  ],
  recommendedActions: [
    "Optimiser le routage USSD aux heures de pointe",
    "Surveiller les erreurs d'acheminement réseau",
  ],
  speakerNotes: ["Présenter les résultats clés aux directeurs opérationnels."],
};

function openXmlEntry(bytes: ArrayBuffer, name: string): string {
  const data = new Uint8Array(bytes);
  const view = new DataView(bytes);
  let end = data.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("ZIP end record missing");
  let entry = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  for (let i = 0; i < count; i++) {
    if (view.getUint32(entry, true) !== 0x02014b50) throw new Error("ZIP entry missing");
    const fileNameLength = view.getUint16(entry + 28, true);
    const extraLength = view.getUint16(entry + 30, true);
    const commentLength = view.getUint16(entry + 32, true);
    const fileName = new TextDecoder().decode(
      data.subarray(entry + 46, entry + 46 + fileNameLength),
    );
    if (fileName === name) {
      const local = view.getUint32(entry + 42, true);
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const compressed = data.subarray(start, start + view.getUint32(entry + 20, true));
      const method = view.getUint16(entry + 10, true);
      const content = method === 8 ? inflateRawSync(compressed) : compressed;
      return new TextDecoder().decode(content);
    }
    entry += 46 + fileNameLength + extraLength + commentLength;
  }
  throw new Error(`ZIP entry ${name} missing`);
}

describe("Export Structural Validation", () => {
  let savedFiles: Array<{ bytes: ArrayBuffer; fileName: string; kind: string }> = [];

  beforeEach(() => {
    savedFiles = [];
    vi.mocked(saveBytes).mockImplementation(async (bytes, fileName, kind) => {
      savedFiles.push({ bytes, fileName, kind });
      return { saved: true, path: `/mock/${fileName}` };
    });
  });

  describe("PDF Export", () => {
    it("generates a valid binary PDF document starting with %PDF- and terminating with %%EOF", async () => {
      const layoutWarnings = vi.spyOn(console, "log");
      await exportTelecomPdf({
        kpi: mockKpi,
        kpiRows: mockKpiRows,
        reportDate: "2026-06-11",
        fileName: "DailyTransactions_2026-06-11.csv",
        deckBrief: {
          brief: mockDeckBrief,
          source: "local",
        },
        insights: [],
        includeAssistantDataset: true,
        revenueGroupRows: mockRevenueGroups,
        hasOverviewSection: () => true,
        canals: mockCanals,
        includeCanalDataset: true,
        statusData: mockStatus,
        includeStatusDataset: true,
        operators: [],
        inclOperators: false,
        regions: [],
        inclRegions: false,
        hourly: mockHourly,
        includeHourlyDataset: true,
        dailyTrend: [],
      });

      expect(savedFiles).toHaveLength(1);
      const { bytes, fileName, kind } = savedFiles[0];

      expect(kind).toBe("pdf");
      expect(fileName).toBe("telecom_report_2026-06-11.pdf");
      expect(bytes.byteLength).toBeGreaterThan(1000);

      const uint8 = new Uint8Array(bytes);
      const header = new TextDecoder("ascii").decode(uint8.subarray(0, 8));
      expect(header.startsWith("%PDF-")).toBe(true);

      const tail = new TextDecoder("ascii").decode(uint8.subarray(-64));
      expect(tail).toContain("%%EOF");
      expect(layoutWarnings.mock.calls.flat().join(" ")).not.toContain("could not fit page");
      layoutWarnings.mockRestore();
    });

    it("includes both VFP cancellation reasons with their counts", async () => {
      await exportTelecomPdf({
        kpi: mockKpi,
        kpiRows: [],
        reportDate: "2026-06-11",
        fileName: "vfp.csv",
        deckBrief: null,
        insights: [],
        includeAssistantDataset: false,
        revenueGroupRows: [],
        hasOverviewSection: () => false,
        canals: [vfpCanal],
        includeCanalDataset: true,
        statusData: [],
        includeStatusDataset: false,
        operators: [],
        inclOperators: false,
        regions: [],
        inclRegions: false,
        hourly: [],
        includeHourlyDataset: false,
        dailyTrend: [],
      });
      const loadingTask = getDocument({ data: new Uint8Array(savedFiles[0].bytes) });
      const pdf = await loadingTask.promise;
      const pageText = await Promise.all(
        Array.from({ length: pdf.numPages }, async (_, i) => {
          const page = await pdf.getPage(i + 1);
          const content = await page.getTextContent();
          return content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
        }),
      );
      expect(pageText.join(" ")).toContain("Annulation suite génération");
      expect(pageText.join(" ")).toContain("Annulation suite Redemption");
      await loadingTask.destroy();
    });
  });

  describe("Excel (.xlsx) Export", () => {
    it("generates a valid OpenXML workbook parseable by ExcelJS with expected sheets", async () => {
      await exportTelecomExcel({
        kpi: mockKpi,
        kpiRows: mockKpiRows,
        reportDate: "2026-06-11",
        deckBrief: {
          brief: mockDeckBrief,
          source: "local",
        },
        insights: [],
        includeAssistantDataset: true,
        revenueGroupRows: mockRevenueGroups,
        hasOverviewSection: () => true,
        canals: mockCanals,
        includeCanalDataset: true,
        statusData: mockStatus,
        includeStatusDataset: true,
        operators: [],
        inclOperators: false,
        regions: [],
        inclRegions: false,
        hourly: mockHourly,
        includeHourlyDataset: true,
        dailyTrend: [],
      });

      expect(savedFiles).toHaveLength(1);
      const { bytes, fileName, kind } = savedFiles[0];

      expect(kind).toBe("xlsx");
      expect(fileName).toBe("telecom_report_2026-06-11.xlsx");
      expect(bytes.byteLength).toBeGreaterThan(1000);

      // Verify structural integrity by parsing with ExcelJS
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(bytes);

      const sheetNames = wb.worksheets.map((ws) => ws.name);
      expect(sheetNames).toContain("KPIs");
      expect(sheetNames).toContain("Narrative");
      expect(sheetNames).toContain("Canaux");
      expect(sheetNames).toContain("Groupes");
      expect(sheetNames).toContain("Statuts");
      expect(sheetNames).toContain("Horaire");

      // Verify row population in KPIs sheet
      const kpiSheet = wb.getWorksheet("KPIs");
      expect(kpiSheet).toBeDefined();
      expect(kpiSheet!.rowCount).toBeGreaterThanOrEqual(mockKpiRows.length + 1);

      // Verify Canaux sheet
      const canalSheet = wb.getWorksheet("Canaux");
      expect(canalSheet).toBeDefined();
      expect(canalSheet!.rowCount).toBeGreaterThanOrEqual(mockCanals.length + 1);
    });

    it("keeps VFP cancellation reasons as separate numeric columns", async () => {
      await exportTelecomExcel({
        kpi: mockKpi,
        kpiRows: [],
        reportDate: "2026-06-11",
        deckBrief: null,
        insights: [],
        includeAssistantDataset: false,
        revenueGroupRows: [],
        hasOverviewSection: () => false,
        canals: [mockCanals[0], vfpCanal],
        includeCanalDataset: true,
        statusData: [],
        includeStatusDataset: false,
        operators: [],
        inclOperators: false,
        regions: [],
        inclRegions: false,
        hourly: [],
        includeHourlyDataset: false,
        dailyTrend: [],
      });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(savedFiles[0].bytes);
      const sheet = wb.getWorksheet("Canaux");
      if (!sheet) throw new Error("Canaux sheet missing");
      expect(sheet.getRow(1).getCell(11).value).toBe("Annulation suite génération");
      expect(sheet.getRow(1).getCell(12).value).toBe("Annulation suite Redemption");
      expect(sheet.getRow(2).getCell(11).value).toBeNull();
      expect(sheet.getRow(3).getCell(11).value).toBe(3);
      expect(sheet.getRow(3).getCell(12).value).toBe(2);
    });
  });

  describe("editable Office exports", () => {
    const options = {
      kpi: mockKpi,
      kpiRows: mockKpiRows,
      reportDate: "2026-06-11",
      fileName: "DailyTransactions_2026-06-11.csv",
      deckBrief: { brief: mockDeckBrief, source: "local" as const },
      insights: [],
      includeAssistantDataset: true,
      revenueGroupRows: mockRevenueGroups,
      hasOverviewSection: () => true,
      canals: mockCanals,
      includeCanalDataset: true,
      statusData: mockStatus,
      includeStatusDataset: true,
      operators: [],
      inclOperators: false,
      regions: [],
      inclRegions: false,
      hourly: mockHourly,
      includeHourlyDataset: true,
      dailyTrend: [],
    };

    it("saves a DOCX with editable KPI, narrative and data tables", async () => {
      const { exportTelecomDocx } = await import("@dn/telecom/domain/export-docx");
      await exportTelecomDocx(options);
      expect(savedFiles).toHaveLength(1);
      expect(savedFiles[0].kind).toBe("docx");
      expect(savedFiles[0].fileName).toBe("telecom_report_2026-06-11.docx");
      const xml = openXmlEntry(savedFiles[0].bytes, "word/document.xml");
      expect(xml).toContain("Volume Total");
      expect(xml).toContain("2 147 380");
      expect(xml).toContain("Performance transactionnelle stable");
      expect(xml).toContain("Paiement Facture");
      expect(xml).toContain("Activité horaire");
    });

    it("saves a PPTX with separate editable summary and chart slides", async () => {
      const { exportTelecomPptx } = await import("@dn/telecom/domain/export-pptx");
      await exportTelecomPptx(options);
      expect(savedFiles).toHaveLength(1);
      expect(savedFiles[0].kind).toBe("pptx");
      expect(savedFiles[0].fileName).toBe("telecom_report_2026-06-11.pptx");
      const slides = Array.from({ length: 10 }, (_, i) => {
        try {
          return openXmlEntry(savedFiles[0].bytes, `ppt/slides/slide${i + 1}.xml`);
        } catch {
          return "";
        }
      }).join("\n");
      expect(slides).toContain("Volume Total");
      expect(slides).toContain("Performance transactionnelle stable");
      expect(slides).toContain("Activité horaire");
      expect(openXmlEntry(savedFiles[0].bytes, "ppt/presentation.xml")).toContain("p:sldId");
    });

    it("includes both VFP cancellation reasons in DOCX and PPTX", async () => {
      const vfpOptions = { ...options, canals: [vfpCanal], statusData: [] };
      const { exportTelecomDocx } = await import("@dn/telecom/domain/export-docx");
      await exportTelecomDocx(vfpOptions);
      const docXml = openXmlEntry(savedFiles[0].bytes, "word/document.xml");
      expect(docXml).toContain("Annulation suite génération");
      expect(docXml).toContain("Annulation suite Redemption");

      const { exportTelecomPptx } = await import("@dn/telecom/domain/export-pptx");
      await exportTelecomPptx(vfpOptions);
      const slides = Array.from({ length: 12 }, (_, i) => {
        try {
          return openXmlEntry(savedFiles[1].bytes, `ppt/slides/slide${i + 1}.xml`);
        } catch {
          return "";
        }
      }).join("\n");
      expect(slides).toContain("Annulation suite génération");
      expect(slides).toContain("Annulation suite Redemption");
    });
  });

  describe("CSV Export", () => {
    it("generates structurally valid KPI CSV lines and headers", () => {
      const csv = buildKpiCsv(mockKpiRows);
      const lines = csv.trim().split("\n");

      expect(lines[0]).toBe('"Métrique","Valeur"');
      expect(lines.length).toBe(mockKpiRows.length + 1);

      for (let i = 0; i < mockKpiRows.length; i++) {
        const [expectedKey, expectedVal] = mockKpiRows[i];
        expect(lines[i + 1]).toBe(`"${expectedKey}","${expectedVal}"`);
      }
    });

    it("generates hierarchical canal CSV with matching 17-column headers and rows", () => {
      const csv = buildHierarchicalCanalCsv(mockCanals);
      const lines = csv.trim().split("\n");

      const header = lines[0];
      const expectedHeader =
        "Catégorie de produits,Type de produits,Lignes bénéficiaires,Produits,Canal,Total,Réussie,Échec,Instance,Annulation,Annulation suite génération,Annulation suite Redemption,Confirmé,TauxRéussite%,MontantTotal_TND,MontantMoyen_TND,Part%";
      expect(header).toBe(expectedHeader);
      expect(lines.length).toBe(mockCanals.length + 1);

      for (let i = 1; i < lines.length; i++) {
        const row = lines[i];
        expect(row.length).toBeGreaterThan(0);
        // Each canal row has numeric values and hierarchy strings
        expect(row).toContain(mockCanals[i - 1].label);
      }
    });

    it("exports both Voucher For Payment cancellation counts without assigning them to other products", () => {
      const [header, other, vfp] = buildHierarchicalCanalCsv([mockCanals[0], vfpCanal]).split("\n");
      expect(header).toContain("Annulation suite génération,Annulation suite Redemption");
      expect(other.split(",").slice(10, 12)).toEqual(["", ""]);
      expect(vfp.split(",").slice(10, 12)).toEqual(["3", "2"]);
    });
  });

  describe("Executive PPTX Export (Moudir)", () => {
    it("generates editable PowerPoint slides with the executive narrative", async () => {
      const messages = [
        {
          id: "m1",
          role: "assistant" as const,
          content: [
            "### Analyse Stratégique Trimestrielle",
            "- La croissance du chiffre d'affaires dépasse les prévisions initiales de +14.2%",
            "- Le segment TTCash consolide sa position dominante avec plus de 60% des flux",
            "- Les incidents d'acheminement aux heures de pointe restent circonscrits",
          ].join("\n"),
          parts: [],
          status: "done" as const,
          createdAt: Date.now(),
        },
      ];

      const deck = await generateExecutivePresentation(messages, {
        title: "Presentation_Executive_Q2",
        datasetName: "DailyTransactions_2026-06-11",
        rowCount: 2147380,
        download: false,
      });

      expect(deck.fileName).toMatch(/^Presentation_Executive_Q2_\d{4}-\d{2}-\d{2}\.pptx$/);
      expect(new Uint8Array(deck.bytes).slice(0, 2)).toEqual(new Uint8Array([80, 75]));
      const slides = [1, 2, 3]
        .map((i) => openXmlEntry(deck.bytes, `ppt/slides/slide${i}.xml`))
        .join("\n");
      expect(slides).toContain("Presentation_Executive_Q2");
      expect(slides).toContain("SYNTHÈSE EXÉCUTIVE");
      expect(slides).toContain("RECOMMANDATIONS");
    });
  });
});
