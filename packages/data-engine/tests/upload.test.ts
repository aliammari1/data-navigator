import { describe, expect, it } from "vitest";
import {
  buildPreviewColumnMetadata,
  defaultSnapshotFileName,
  defaultUploadDisplayName,
  getUploadBasename,
  getUploadFileExtension,
  inferPreviewColumnType,
  inferUploadDelimiter,
  isCsvLikeUploadFormat,
  isParquetUploadFormat,
  normalizeUploadExtension,
  type RegisteredDatasetWithPreview,
  sanitizeUploadTableName,
  stripFileExtension,
  toLoadedUploadTable,
} from "../src/index.js";

describe("upload path & format helpers", () => {
  it("extracts extensions, basenames, and display names cleanly", () => {
    expect(getUploadFileExtension("/data/report.CSV?v=1#top")).toBe("csv");
    expect(getUploadBasename("C:\\data\\sales.tsv")).toBe("sales.tsv");
    expect(stripFileExtension("archive.tar.gz")).toBe("archive.tar");
    expect(defaultUploadDisplayName("/data/monthly_report.parquet")).toBe("monthly_report");
    expect(defaultUploadDisplayName(".csv")).toBe("dataset");
  });

  it("normalizes supported extensions and rejects unsupported ones", () => {
    expect(normalizeUploadExtension("/data/a.tsv")).toBe("tsv");
    expect(normalizeUploadExtension("/data/a.txt", "parquet")).toBe("parquet");
    expect(() => normalizeUploadExtension("/data/a.xlsx")).toThrow(/Unsupported dataset file type/);
  });

  it("classifies csv-like and parquet formats and infers TSV delimiter", () => {
    expect(isCsvLikeUploadFormat("csv")).toBe(true);
    expect(isCsvLikeUploadFormat("parquet")).toBe(false);
    expect(isParquetUploadFormat("pq")).toBe(true);
    expect(inferUploadDelimiter("tsv")).toBe("\t");
    expect(inferUploadDelimiter("tsv", "|")).toBe("|");
    expect(inferUploadDelimiter("csv")).toBeUndefined();
  });

  it("sanitizes upload table names and snapshot filenames", () => {
    expect(sanitizeUploadTableName("Sales Data 2024!.csv")).toBe("sales_data_2024");
    expect(sanitizeUploadTableName("---.csv")).toBe("dataset");
    expect(sanitizeUploadTableName(`${"a".repeat(70)}.csv`).length).toBe(60);
    expect(defaultSnapshotFileName({ id: "ds_1", displayName: "Q3: Revenue / 2026.csv" })).toBe(
      "q3_revenue_2026.parquet",
    );
  });
});

describe("preview column metadata & table mapping", () => {
  it("infers coarse preview types using the >80% threshold", () => {
    expect(inferPreviewColumnType([null, undefined, ""])).toBe("string");
    expect(inferPreviewColumnType([1, 2, 3, 4, 5, "x"])).toBe("number");
    expect(inferPreviewColumnType(["true", "false", "true", "true", "true"])).toBe("boolean");
    expect(
      inferPreviewColumnType([
        "2026-01-01",
        "2026-01-02",
        "2026-01-03",
        "2026-01-04",
        "2026-01-05",
        "bad",
      ]),
    ).toBe("date");
    expect(inferPreviewColumnType(["2026-01-01", "2026-01-02", "bad"])).toBe("string");
  });

  it("maps RegisteredDatasetWithPreview to LoadedUploadTable with preview stats", () => {
    const dataset: RegisteredDatasetWithPreview = {
      id: "ds-1",
      displayName: "Sales",
      viewName: "ds_1",
      sourcePath: "/data/sales.csv",
      cachePath: "/cache/ds-1.parquet",
      sourceFormat: "csv",
      rowCount: 3,
      sizeBytes: 52,
      columns: [
        { name: "region", type: "VARCHAR", nullable: true },
        { name: "amount", type: "", nullable: false },
      ],
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      previewRows: [
        { region: "north", amount: 10 },
        { region: "south", amount: 20 },
        { region: null, amount: 30 },
      ],
    };

    const meta = buildPreviewColumnMetadata(dataset.columns, dataset.previewRows);
    expect(meta[0]).toEqual({
      name: "region",
      type: "VARCHAR",
      nullCount: 1,
      distinctCount: 2,
      min: undefined,
      max: undefined,
      mean: undefined,
      sample: ["north", "south"],
    });
    expect(meta[1]).toEqual({
      name: "amount",
      type: "number",
      nullCount: 0,
      distinctCount: 3,
      min: 10,
      max: 30,
      mean: 20,
      sample: [10, 20, 30],
    });

    const table = toLoadedUploadTable(dataset, "csv", 2);
    expect(table.tableName).toBe("ds_1");
    expect(table.sizeBytes).toBe(52);
    expect(table.datasetId).toBe("ds-1");
    expect(table.previewRows).toHaveLength(2);
    expect(table.metadataSource).toBe("preview");
  });
});
