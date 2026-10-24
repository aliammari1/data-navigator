import { describe, expect, it } from "vitest";
import { canalCaseExpr } from "@/features/telecom/lib/sql";
import type { ColumnMapping } from "@/features/telecom/types";

const baseMapping = (): ColumnMapping => ({
  transactionId: "TRANSACTION_ID",
  transactionDate: "TRANSACTION_DATE",
  transactionTime: "",
  canal: "CHANNEL",
  serviceCode: "SERVICE_CLASS_NAME",
  serviceName: "SERVICE_CLASS_NAME",
  transactionType: "BRAND_CATEGORY_NAME",
  subscriberType: "",
  msisdn: "ACCOUNT_MSISDN",
  amount: "ORIGINAL_AMOUNT",
  status: "TRANSACTION_STATUS",
  errorCode: "",
  errorMessage: "",
  operator: "",
  region: "",
  processingTimeMs: "",
  previousBalance: "",
  newBalance: "",
  totalAmount: "",
  retryCount: "",
});

describe("SERVICE_CLASS_NAME canal fallbacks", () => {
  it("maps common synthetic / export product codes to canal family labels", () => {
    const sql = canalCaseExpr(baseMapping());
    expect(sql).toContain("BILL_PAYMENT%");
    expect(sql).toContain("'MOBILE_TTCASH'");
    expect(sql).toContain("'FIXED_TTCASH'");
    expect(sql).toContain("'INTERNET_SADIA'");
    expect(sql).toContain("EVOUCHER_RECHARGE_REDEMPTION_N%");
    expect(sql).toContain("EVOUCHER_RECHARGE_REDEMPTION_F%");
    expect(sql).toContain("'Bill Payment'");
    expect(sql).toContain("'Mobile by TTCASH'");
    expect(sql).toContain("'Internet Sabba'");
  });
});
