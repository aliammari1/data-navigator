import { describe, expect, it } from "vitest";
import {
  captureMoudirExport,
  captureTelecomExport,
  type MoudirExportSnapshot,
} from "@/features/desktop/lib/editable-export";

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
});
