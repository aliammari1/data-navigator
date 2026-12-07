import {
  captureTelecomExport,
  type MoudirExportSnapshot,
  renderEditableExport,
} from "@dn/telecom/domain/editable-export";
import { describe, expect, it, vi } from "vitest";
import "@/adapters/telecom/export-host";
import { captureMoudirExport } from "@/adapters/telecom/moudir-export";

vi.mock("@/core/branding/export-branding", () => ({ getExportBranding: async () => null }));

vi.mock("@dn/telecom/domain/export-pdf", () => ({
  exportTelecomPdf: vi.fn(async () => new Uint8Array([1, 2, 3]).buffer),
}));
vi.mock("@dn/telecom/domain/export-excel", () => ({
  exportTelecomExcel: vi.fn(async () => new Uint8Array([4, 5, 6]).buffer),
}));
vi.mock("@dn/telecom/domain/export-docx", () => ({
  exportTelecomDocx: vi.fn(async () => new Uint8Array([7, 8, 9]).buffer),
}));
vi.mock("@dn/telecom/domain/export-pptx", () => ({
  exportTelecomPptx: vi.fn(async () => new Uint8Array([10, 11, 12]).buffer),
}));
vi.mock("@dn/ai-assistant/export", () => ({
  generateExecutivePresentation: vi.fn(async () => ({ html: "<html>slides</html>" })),
}));

describe("editable export snapshot", () => {
  it("stores selected sections and removes functions from the telecom source", () => {
    const source = captureTelecomExport({
      kpi: null,
      kpiRows: [["Transactions", 12]],
      reportDate: "2026-10-08",
      fileName: "transactions.csv",
      deckBrief: null,
      insights: [],
      includeAssistantDataset: false,
      revenueGroupRows: [],
      hasOverviewSection: (key) => key === "revenueGroups" || key === "dailyTrend",
      canals: [],
      includeCanalDataset: false,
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

    expect(source.type).toBe("telecom");
    expect(source.data.overviewSections).toEqual(["revenueGroups", "dailyTrend"]);
    expect(JSON.stringify(source)).not.toContain("hasOverviewSection");
    expect(source.data.kpiRows).toEqual([["Transactions", 12]]);
  });

  it("stores moudir export snapshot properly", () => {
    const source = captureMoudirExport([], {
      title: "Executive Report",
    });

    expect(source.type).toBe("moudir");
    expect((source.data as MoudirExportSnapshot).options.title).toBe("Executive Report");
  });

  it("renders all formats of telecom exports through renderEditableExport", async () => {
    const source = captureTelecomExport({
      kpi: null,
      kpiRows: [["Transactions", 12]],
      reportDate: "2026-10-08",
      fileName: "transactions.csv",
      deckBrief: null,
      insights: [],
      includeAssistantDataset: false,
      revenueGroupRows: [],
      hasOverviewSection: () => true,
      canals: [],
      includeCanalDataset: false,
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

    const pdf = await renderEditableExport(source, "pdf");
    expect(new Uint8Array(pdf)).toEqual(new Uint8Array([1, 2, 3]));

    const xlsx = await renderEditableExport(source, "xlsx");
    expect(new Uint8Array(xlsx)).toEqual(new Uint8Array([4, 5, 6]));

    const docx = await renderEditableExport(source, "docx");
    expect(new Uint8Array(docx)).toEqual(new Uint8Array([7, 8, 9]));

    const pptx = await renderEditableExport(source, "pptx");
    expect(new Uint8Array(pptx)).toEqual(new Uint8Array([10, 11, 12]));
  });

  it("renders moudir PPTX exports through renderEditableExport and rejects non-pptx", async () => {
    const source = captureMoudirExport([], {
      title: "Executive Report",
      chartImages: new Map([["c1", "data:image/png;base64,aaa"]]),
    });

    const pptx = await renderEditableExport(source, "pptx");
    expect(new TextDecoder().decode(pptx)).toContain("<html>slides</html>");

    await expect(renderEditableExport(source, "pdf")).rejects.toThrow(
      "Moudir exports support PPTX only.",
    );
  });
});
