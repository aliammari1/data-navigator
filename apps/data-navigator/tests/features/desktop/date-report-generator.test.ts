import { bindTelecomQueryHost } from "@dn/telecom/domain/host-port";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import "@/adapters/telecom/date-report-host";
import {
  bytesToDataUrl,
  createDateReport,
  getDateVariants,
  verifyFileForDate,
} from "@dn/telecom/domain/date-report-generator";
import { type Dataset, useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";

bindTelecomQueryHost((sql) => runReadOnlyQuery(sql));

vi.mock("@/adapters/duckdb/duckdb", () => ({
  quoteIdent: (s: string) => `"${s}"`,
  runReadOnlyQuery: vi.fn(async (sql: string) => {
    if (sql.includes("dailytransactions_test")) {
      return [
        {
          TRANSACTION_ID: "TX_001",
          TRANSACTION_DATE: "2026-03-01 10:15:00",
          ORIGINAL_AMOUNT: 45.5,
          TRANSACTION_STATUS: "SUCCESS",
          CHANNEL: "Web Portal",
          ACCOUNT_ID: "ACC_99",
        },
        {
          TRANSACTION_ID: "TX_002",
          TRANSACTION_DATE: "2026-03-01 11:20:00",
          ORIGINAL_AMOUNT: 12.0,
          TRANSACTION_STATUS: "DECLINED",
          CHANNEL: "Mobile App",
          ACCOUNT_ID: "ACC_100",
        },
      ];
    }
    return [];
  }),
}));

vi.mock("@/adapters/electron/electron-fs", () => ({
  hasElectronFS: () => false,
  saveFileDialog: vi.fn(),
  writeLocalFile: vi.fn(),
  localFileExists: vi.fn(async (name: string) => name.includes("20260301")),
  readLocalFile: vi.fn(async (filePath: string) => {
    if (filePath.includes("untrusted")) {
      throw new Error("Blocked read access to untrusted path");
    }
    return new TextEncoder().encode(
      "TRANSACTION_ID,TRANSACTION_DATE,ORIGINAL_AMOUNT,TRANSACTION_STATUS,CHANNEL,ACCOUNT_ID\n" +
        "TX_1,2026-03-01 09:00:00,10.0,SUCCESS,USSD,ACC_1\n" +
        "TX_2,2026-03-01 09:30:00,15.0,REFUND,USSD,ACC_2\n" +
        "TX_3,2026-03-01 10:00:00,20.0,PENDING,USSD,ACC_3\n",
    ).buffer;
  }),
}));

vi.mock("@dn/telecom/domain/export-excel", () => ({
  exportTelecomExcel: vi.fn(async () => new Uint8Array([1, 2, 3]).buffer),
}));
vi.mock("@dn/telecom/domain/export-docx", () => ({
  exportTelecomDocx: vi.fn(async () => new Uint8Array([4, 5, 6]).buffer),
}));
vi.mock("@dn/telecom/domain/export-pptx", () => ({
  exportTelecomPptx: vi.fn(async () => new Uint8Array([7, 8, 9]).buffer),
}));
vi.mock("@dn/telecom/domain/export-pdf", () => ({
  exportTelecomPdf: vi.fn(async () => new Uint8Array([10, 11, 12]).buffer),
}));

describe("date-report-generator", () => {
  beforeEach(() => {
    useDesktopStore.setState({ desktopFiles: [] });
    useFoldersStore.setState({ catalogExports: [] });
    useDataStore.setState({ datasets: [] });
  });

  describe("getDateVariants", () => {
    it("generates variants for YYYY-MM-DD", () => {
      const variants = getDateVariants("2026-03-01");
      expect(variants).toContain("2026-03-01");
      expect(variants).toContain("20260301");
      expect(variants).toContain("01-03-2026");
      expect(variants).toContain("01032026");
    });

    it("generates variants for DD-MM-YYYY", () => {
      const variants = getDateVariants("01-03-2026");
      expect(variants).toContain("01-03-2026");
      expect(variants).toContain("01032026");
      expect(variants).toContain("2026-03-01");
      expect(variants).toContain("20260301");
    });
  });

  describe("verifyFileForDate", () => {
    it("finds file from workspace root", async () => {
      const match = await verifyFileForDate("2026-03-01");
      expect(match.found).toBe(true);
      expect(match.source).toBe("root");
      expect(match.fileName).toBe("DailyTransactions_20260301.csv");
    });

    it("finds file from desktop store", async () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "f1",
            name: "transactions_20251225.csv",
            kind: "csv",
            size: 100,
            createdAt: Date.now(),
            dataUrl: "data:text/csv;base64,VEVTVA==",
          },
        ],
      });
      const match = await verifyFileForDate("2025-12-25");
      expect(match.found).toBe(true);
      expect(match.source).toBe("desktop");
      expect(match.fileName).toBe("transactions_20251225.csv");
    });

    it("finds file from data store datasets and attaches viewName", async () => {
      const mockDataset: Dataset = {
        id: "ds_test",
        name: "dailytransactions_synthetic_1m_20250430_20260430",
        tableName: "dailytransactions_test",
        viewName: "dailytransactions_test",
        sourcePath: "/home/user/Documents/DailyTransactions_synthetic_1M_20250430_20260430.csv",
        source: "upload",
        format: "csv",
        rowCount: 1000,
        colCount: 6,
        sizeBytes: 1024,
        columns: [],
        tags: [],
        description: "Test synthetic dataset",
        qualityScore: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      useDataStore.setState({ datasets: [mockDataset] });

      const match = await verifyFileForDate("2025-04-30");
      expect(match.found).toBe(true);
      expect(match.source).toBe("dataset");
      expect(match.viewName).toBe("dailytransactions_test");
    });

    it("finds file from folders store catalog exports", async () => {
      useFoldersStore.setState({
        catalogExports: [
          {
            id: "c1",
            name: "Catalog_Export_20260215.csv",
            path: "/path/Catalog_Export_20260215.csv",
            sizeBytes: 500,
            rowCount: 10,
            colCount: 4,
            createdAt: new Date().toISOString(),
          },
        ],
      });

      const match = await verifyFileForDate("2026-02-15");
      expect(match.found).toBe(true);
      expect(match.source).toBe("catalog");
      expect(match.fileName).toBe("Catalog_Export_20260215.csv");
    });

    it("returns found=false if no matching date file exists", async () => {
      const match = await verifyFileForDate("1999-01-01");
      expect(match.found).toBe(false);
    });
  });

  describe("createDateReport", () => {
    it("generates an Excel report querying DuckDB view directly", async () => {
      const matched = {
        found: true,
        fileName: "dailytransactions_synthetic_1m_20250430_20260430",
        viewName: "dailytransactions_test",
        filePath: "/untrusted/path.csv",
        source: "dataset" as const,
      };

      const result = await createDateReport({
        dateStr: "2026-03-01",
        kind: "xlsx",
        matchedFile: matched,
      });

      expect(result.fileName).toBe("Rapport_Telecom_2026-03-01.xlsx");
      expect(result.bytes.byteLength).toBe(3);
      expect(
        result.dataUrl.startsWith(
          "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,",
        ),
      ).toBe(true);
    });

    it("generates report falling back to CSV text from local file", async () => {
      const matched = {
        found: true,
        fileName: "DailyTransactions_20260301.csv",
        filePath: "/trusted/DailyTransactions_20260301.csv",
        source: "root" as const,
      };

      const result = await createDateReport({
        dateStr: "2026-03-01",
        kind: "xlsx",
        matchedFile: matched,
      });

      expect(result.fileName).toBe("Rapport_Telecom_2026-03-01.xlsx");
      expect(result.bytes.byteLength).toBe(3);
    });

    it("generates report with dataUrl content directly", async () => {
      const csv =
        "TRANSACTION_ID,TRANSACTION_DATE,ORIGINAL_AMOUNT,TRANSACTION_STATUS,CHANNEL\n" +
        "TX_1,2026-03-01 10:00:00,10.0,SUCCESS,USSD\n";
      const dataUrl = `data:text/csv;base64,${btoa(csv)}`;

      const matched = {
        found: true,
        fileName: "embedded.csv",
        dataUrl,
        source: "desktop" as const,
      };

      const result = await createDateReport({
        dateStr: "2026-03-01",
        kind: "xlsx",
        matchedFile: matched,
      });

      expect(result.fileName).toBe("Rapport_Telecom_2026-03-01.xlsx");
    });

    it("generates Word, PowerPoint, and PDF reports accurately", async () => {
      const matched = {
        found: true,
        fileName: "dailytransactions_synthetic_1m_20250430_20260430",
        viewName: "dailytransactions_test",
        source: "dataset" as const,
      };

      const docx = await createDateReport({
        dateStr: "2026-03-01",
        kind: "docx",
        matchedFile: matched,
      });
      expect(docx.fileName).toBe("Rapport_Telecom_2026-03-01.docx");

      const pptx = await createDateReport({
        dateStr: "2026-03-01",
        kind: "pptx",
        matchedFile: matched,
      });
      expect(pptx.fileName).toBe("Rapport_Telecom_2026-03-01.pptx");

      const pdf = await createDateReport({
        dateStr: "2026-03-01",
        kind: "pdf",
        matchedFile: matched,
      });
      expect(pdf.fileName).toBe("Rapport_Telecom_2026-03-01.pdf");
    });

    it("converts bytes to base64 dataUrl with helper", () => {
      const bytes = new Uint8Array([65, 66, 67]);
      const dataUrl = bytesToDataUrl(bytes, "pdf");
      expect(dataUrl).toBe("data:application/pdf;base64,QUJD");
    });
  });
});
