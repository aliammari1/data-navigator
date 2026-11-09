import { describe, expect, it } from "vitest";
import {
  buildRevenueViewModel,
  buildRevenueWaterfall,
  calculateRevenueSplit,
  getChannelSqlCondition,
  type RevenueInputRow,
} from "@/features/telecom/lib/revenue-view-model";

describe("revenue-view-model", () => {
  const sampleRows: RevenueInputRow[] = [
    { name: "Espaces TT", count: 100, amount: 1500, isRevenue: true },
    { name: "USSD 136", count: 200, amount: 2500, isRevenue: true },
    { name: "USSD 170", count: 50, amount: 500, isRevenue: false },
    { name: "SMT", count: 80, amount: 1000, isRevenue: true },
    { name: "Bonus DTone", count: 40, amount: 200, isRevenue: false },
    { name: "Callcenter/XV", count: 10, amount: 100, isRevenue: false },
  ];

  it("calculates revenue vs non-revenue split correctly", () => {
    const split = calculateRevenueSplit(sampleRows);
    expect(split.totalCount).toBe(480);
    expect(split.totalAmount).toBe(5800);
    expect(split.revenueAmount).toBe(5000); // 1500 + 2500 + 1000
    expect(split.revenueCount).toBe(380); // 100 + 200 + 80
    expect(split.nonRevenueAmount).toBe(800); // 500 + 200 + 100
    expect(split.nonRevenueCount).toBe(100); // 50 + 40 + 10

    // Revenue rate: 5000 / 5800 * 100 ~= 86.21%
    expect(split.revenueRate).toBeCloseTo(86.21, 1);
    expect(split.nonRevenueRate).toBeCloseTo(13.79, 1);
  });

  it("handles empty or zero data safely without NaN", () => {
    const split = calculateRevenueSplit([]);
    expect(split.totalAmount).toBe(0);
    expect(split.revenueAmount).toBe(0);
    expect(split.nonRevenueAmount).toBe(0);
    expect(split.revenueRate).toBe(0);
    expect(split.nonRevenueRate).toBe(0);
  });

  it("builds view-model with ranked channels and chart segments", () => {
    const vm = buildRevenueViewModel(sampleRows);
    expect(vm.kpis.revenueAmount).toBe(5000);
    expect(vm.kpis.nonRevenueAmount).toBe(800);

    // Distribution pie segments
    expect(vm.pieSegments).toHaveLength(2);
    expect(vm.pieSegments[0].name).toBe("Revenu");
    expect(vm.pieSegments[0].value).toBe(5000);
    expect(vm.pieSegments[1].name).toBe("Non Revenu");
    expect(vm.pieSegments[1].value).toBe(800);

    // Channel rows sorted by amount descending
    expect(vm.channelRows[0].name).toBe("USSD 136");
    expect(vm.channelRows[0].amount).toBe(2500);
    expect(vm.channelRows[0].typeLabel).toBe("Revenu");

    // Check share of revenue for top revenue channel: 2500 / 5000 = 50%
    expect(vm.channelRows[0].shareOfRevenue).toBe(50);
  });

  it("builds waterfall model decomposing gross into deductions and net", () => {
    const vm = buildRevenueViewModel(sampleRows);
    const waterfall = buildRevenueWaterfall(vm.kpis, vm.channelRows);

    expect(waterfall.length).toBeGreaterThanOrEqual(3);
    const gross = waterfall[0];
    expect(gross.category).toBe("gross");
    expect(gross.amount).toBe(5800);

    const net = waterfall[waterfall.length - 1];
    expect(net.category).toBe("net");
    expect(net.amount).toBe(5000);

    const deductions = waterfall.filter((w) => w.category === "deduction");
    const totalDeductions = deductions.reduce((sum, d) => sum + d.amount, 0);
    expect(totalDeductions).toBe(800);
  });

  it("keeps revenue classification for inactive channels and computes count shares", () => {
    const vm = buildRevenueViewModel([
      ...sampleRows,
      { name: "Espaces TT", count: 0, amount: 0, isRevenue: true },
      { name: "Bonus DTone", count: 0, amount: 0, isRevenue: false },
    ]);
    const inactiveRevenue = vm.channelRows.find((r) => r.name === "Espaces TT" && r.amount === 0);
    expect(inactiveRevenue?.isRevenue).toBe(true);
    expect(inactiveRevenue?.typeLabel).toBe("Revenu");
    const inactiveExcluded = vm.channelRows.find((r) => r.name === "Bonus DTone" && r.amount === 0);
    expect(inactiveExcluded?.isRevenue).toBe(false);
    // USSD 136 has 200 of 480 transactions -> 41.67% of volume
    expect(vm.channelRows.find((r) => r.name === "USSD 136")?.shareOfCount).toBeCloseTo(41.67, 1);
  });

  it("retrieves DuckDB SQL condition for a channel", () => {
    const ussdCondition = getChannelSqlCondition("USSD 170");
    expect(ussdCondition).toContain("ACCOUNT_LAYER_ID AS INT) = 6");

    const smtCondition = getChannelSqlCondition("SMT");
    expect(smtCondition).toContain("BRAND_D");

    const unknownCondition = getChannelSqlCondition("NonExistentChannel");
    expect(unknownCondition).toBe("N/A");
  });
});
