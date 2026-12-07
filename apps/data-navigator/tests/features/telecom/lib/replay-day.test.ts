import { fetchReplayDates, fetchReplayDay, selectReplaySlice } from "@dn/telecom/domain/replay-day";
import type { CanalSummary, KPISummary } from "@dn/telecom/domain/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/adapters/telecom/bind-host";
import { DEFAULT_MAPPING } from "@dn/telecom/domain/session-store";

const runReadOnlyQuery = vi.fn();
vi.mock("@/adapters/duckdb/duckdb", () => ({
  runReadOnlyQuery: (...args: unknown[]) => runReadOnlyQuery(...args),
}));

const baseKpi: KPISummary = {
  totalTransactions: 1_000_000,
  successCount: 600_000,
  declinedCount: 200_000,
  instanceCount: 100_000,
  refundCount: 50_000,
  submittedCount: 50_000,
  successRate: 60,
  totalAmount: 10_000_000,
  avgAmount: 16.67,
  avgProcessingMs: 0,
  uniqueCustomers: 200_000,
  peakHour: 12,
  topErrorCode: "N/A",
};

const baseCanals: CanalSummary[] = [
  {
    key: "bill_payment",
    label: "Bill Payment",
    icon: () => null,
    color: "#000",
    bgColor: "#000",
    borderColor: "#000",
    total: 500_000,
    success: 300_000,
    declined: 100_000,
    instance: 50_000,
    refund: 25_000,
    submitted: 25_000,
    amount: 5_000_000,
    successRate: 60,
    avgAmount: 16.67,
    share: 50,
  },
];

describe("calendar-day replay", () => {
  beforeEach(() => runReadOnlyQuery.mockReset());

  it("offers dates found in the timestamp column, including a single-day file", async () => {
    runReadOnlyQuery.mockResolvedValue([{ day: "2026-04-30" }]);

    expect(await fetchReplayDates("daily_tx", DEFAULT_MAPPING)).toEqual(["2026-04-30"]);
    expect(String(runReadOnlyQuery.mock.calls[0][0])).toContain('"TRANSACTION_DATE"');
  });

  it("filters the mapped timestamp to the selected calendar date", async () => {
    runReadOnlyQuery
      .mockResolvedValueOnce([{ column_name: "ACCOUNT_MSISDN" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await fetchReplayDay("daily_tx", DEFAULT_MAPPING, [], "2026-04-30");

    const sql = String(runReadOnlyQuery.mock.calls[1][0]);
    expect(sql).toContain('"TRANSACTION_DATE"');
    expect(sql).toContain("%d/%m/%Y %H:%M:%S");
    expect(sql).toContain("DATE '2026-04-30'");
    expect(sql).toContain("GROUP BY hour, status, canal");
  });

  it("uses exact daily and hourly groups instead of scaling whole-file totals", () => {
    const day = {
      tableName: "daily_tx",
      date: "2026-04-30",
      groups: [
        { hour: 9, status: "SUCCESS", canal: "Bill Payment", total: 80, amount: 800 },
        { hour: 9, status: "DECLINED", canal: "Bill Payment", total: 20, amount: 200 },
        { hour: 10, status: "SUCCESS", canal: "Bill Payment", total: 30, amount: 300 },
      ],
      distinct: [
        { hour: 9, uniqueCustomers: 70, avgProcessingMs: 0 },
        { hour: 10, uniqueCustomers: 28, avgProcessingMs: 0 },
        { hour: null, uniqueCustomers: 91, avgProcessingMs: 0 },
      ],
    };

    const full = selectReplaySlice(day, null, baseKpi, baseCanals);
    const nine = selectReplaySlice(day, 9, baseKpi, baseCanals);

    expect(full.kpi.totalTransactions).toBe(130);
    expect(full.kpi.uniqueCustomers).toBe(91);
    expect(nine.kpi.totalTransactions).toBe(100);
    expect(nine.kpi.successCount).toBe(80);
    expect(nine.kpi.declinedCount).toBe(20);
    expect(nine.canals[0].total).toBe(100);
    expect(nine.statusData).toEqual([
      { status: "SUCCESS", count: 80, amount: 800 },
      { status: "DECLINED", count: 20, amount: 200 },
    ]);
    expect(nine.hourly.find((row) => row.hour === 9)?.total).toBe(100);
  });
});
