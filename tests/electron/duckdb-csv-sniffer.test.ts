import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sniffCsvDelimiter, sniffDelimiterFromText } from "../../electron/duckdb-service";

describe("sniffDelimiterFromText", () => {
  it("detects pipe delimiter in pipe-separated headers and data", () => {
    const sample = [
      "ACCOUNT_ID|ACCOUNT_NAME|CUSTOMER_MSISDN|SERVICE_NAME",
      "260000|ACC_260000|21690000000|Bill_Payment",
      "260001|ACC_260001|21690000001|Voucher_Recharge",
      "260002|ACC_260002|21690000002|Data_Bundle",
    ].join("\n");

    expect(sniffDelimiterFromText(sample)).toBe("|");
  });

  it("detects comma delimiter in standard CSV", () => {
    const sample = [
      "id,name,role,department",
      "1,Alice,Engineer,Platform",
      "2,Bob,Designer,Product",
      "3,Charlie,Manager,Engineering",
    ].join("\n");

    expect(sniffDelimiterFromText(sample)).toBe(",");
  });

  it("detects semicolon delimiter in European CSVs", () => {
    const sample = [
      "nom;prenom;solde;date",
      "Dupont;Jean;1250,50;2025-01-01",
      "Martin;Sophie;3400,00;2025-01-02",
      "Durand;Pierre;850,25;2025-01-03",
    ].join("\n");

    // Semicolon is consistent across lines even when comma is used as decimal separator
    expect(sniffDelimiterFromText(sample)).toBe(";");
  });

  it("detects tab delimiter in TSV files", () => {
    const sample = ["colA\tcolB\tcolC", "val1\tval2\tval3", "val4\tval5\tval6"].join("\n");

    expect(sniffDelimiterFromText(sample)).toBe("\t");
  });

  it("returns undefined for text without candidate delimiters", () => {
    const sample = ["SingleLineWithoutDelimiters", "SecondLineWithoutDelimiters"].join("\n");

    expect(sniffDelimiterFromText(sample)).toBeUndefined();
  });

  it("returns undefined for empty input", () => {
    expect(sniffDelimiterFromText("")).toBeUndefined();
    expect(sniffDelimiterFromText("   \n\n  ")).toBeUndefined();
  });

  it("correctly identifies pipe delimiter on DailyTransactions actual file if present", async () => {
    const filePath =
      "/home/thethirdone/Documents/DailyTransactions_synthetic_1M_part01_of10_20250430_20260430.csv";
    if (!existsSync(filePath)) {
      const sample = ["ACCOUNT_ID|ACCOUNT_NAME|CUSTOMER_MSISDN", "1|ACC_1|21690000000"].join("\n");
      expect(sniffDelimiterFromText(sample)).toBe("|");
      return;
    }
    const delim = await sniffCsvDelimiter(filePath);
    expect(delim).toBe("|");
  });
});
