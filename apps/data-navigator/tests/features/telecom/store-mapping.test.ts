import { DEFAULT_MAPPING, inferColumnMapping } from "@dn/telecom/domain/session-store";
import { colExpr } from "@dn/telecom/domain/sql";
import { describe, expect, it } from "vitest";

describe("inferColumnMapping", () => {
  it("falls back to DEFAULT_MAPPING when columns array is empty", () => {
    const result = inferColumnMapping([]);
    expect(result.transactionId).toBe(DEFAULT_MAPPING.transactionId);
    expect(result.amount).toBe(DEFAULT_MAPPING.amount);
    expect(result.msisdn).toBe(DEFAULT_MAPPING.msisdn);
  });

  it("prioritizes CUSTOMER_MSISDN over ACCOUNT_MSISDN for subscriber identification", () => {
    const cols = [
      "ACCOUNT_ID",
      "ACCOUNT_MSISDN",
      "CUSTOMER_MSISDN",
      "TRANSACTION_ID",
      "TRANSACTION_DATE",
      "ORIGINAL_AMOUNT",
      "TRANSACTION_STATUS",
      "CHANNEL",
    ];
    const result = inferColumnMapping(cols);
    expect(result.msisdn).toBe("CUSTOMER_MSISDN");
  });

  it("falls back to ACCOUNT_MSISDN when CUSTOMER_MSISDN is absent", () => {
    const cols = [
      "ACCOUNT_ID",
      "ACCOUNT_MSISDN",
      "TRANSACTION_ID",
      "TRANSACTION_DATE",
      "ORIGINAL_AMOUNT",
      "TRANSACTION_STATUS",
      "CHANNEL",
    ];
    const result = inferColumnMapping(cols);
    expect(result.msisdn).toBe("ACCOUNT_MSISDN");
  });

  it("automatically generates DATEDIFF expression for processingTimeMs when REQUEST_DATE and APPROVE_DATE exist", () => {
    const cols = [
      "TRANSACTION_ID",
      "REQUEST_DATE",
      "APPROVE_DATE",
      "ORIGINAL_AMOUNT",
      "TRANSACTION_STATUS",
    ];
    const result = inferColumnMapping(cols);
    expect(result.processingTimeMs).toContain("DATEDIFF('millisecond'");
    expect(result.processingTimeMs).toContain("REQUEST_DATE");
    expect(result.processingTimeMs).toContain("APPROVE_DATE");
  });

  it("uses PROCESSING_TIME_MS directly when explicitly present", () => {
    const cols = ["TRANSACTION_ID", "PROCESSING_TIME_MS", "REQUEST_DATE", "APPROVE_DATE"];
    const result = inferColumnMapping(cols);
    expect(result.processingTimeMs).toBe("PROCESSING_TIME_MS");
  });
});

describe("colExpr SQL expression handling", () => {
  it("returns NULL for empty or falsy strings", () => {
    expect(colExpr("")).toBe("NULL");
  });

  it("quotes simple identifiers", () => {
    expect(colExpr("ORIGINAL_AMOUNT")).toBe('"ORIGINAL_AMOUNT"');
    expect(colExpr("CUSTOMER_MSISDN")).toBe('"CUSTOMER_MSISDN"');
  });

  it("preserves complex expressions without double-quoting them", () => {
    const expr = "DATEDIFF('millisecond', REQUEST_DATE, APPROVE_DATE)";
    expect(colExpr(expr)).toBe(expr);

    const coalesceExpr = "COALESCE(CUSTOMER_MSISDN, ACCOUNT_MSISDN)";
    expect(colExpr(coalesceExpr)).toBe(coalesceExpr);
  });
});
