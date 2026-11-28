import { describe, expect, it } from "vitest";
import {
  buildRevenueFamilies,
  buildRevenueSankeyDataset,
  buildRevenueSpecCsvLines,
  buildRevenueViewModel,
  buildRevenueWaterfall,
  calculateRevenueSplit,
  describeRevenueFinding,
  getChannelSqlCondition,
  previousPeriodRange,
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

  it("splits mixed Revenu and Non-Revenu rows across top channels, waterfall, and finding", () => {
    const mixedRows: RevenueInputRow[] = [
      {
        name: "CallCenter/XV",
        count: 100,
        amount: 1200,
        revenueAmount: 900,
        nonRevenueAmount: 300,
        revenueCount: 75,
        nonRevenueCount: 25,
      },
      { name: "Espaces TT", count: 50, amount: 500, isRevenue: true },
      { name: "USSD 170", count: 20, amount: 100, isRevenue: false },
    ];
    const vm = buildRevenueViewModel(mixedRows);
    const mixedChannel = vm.channelRows.find((r) => r.name === "CallCenter/XV");
    expect(mixedChannel?.revenueAmount).toBe(900);
    expect(mixedChannel?.nonRevenueAmount).toBe(300);

    // Ranked by revenueAmount: CallCenter/XV (900) leads Espaces TT (500)
    expect(vm.topRevenueChannels.map((c) => [c.name, c.revenueAmount])).toEqual([
      ["CallCenter/XV", 900],
      ["Espaces TT", 500],
    ]);

    // Waterfall deducts only the nonRevenueAmount (300 + 100 = 400), leaving net = 1400
    const waterfall = buildRevenueWaterfall(vm.kpis, vm.channelRows);
    const deductions = waterfall.filter((w) => w.category === "deduction");
    expect(deductions.reduce((sum, d) => sum + d.amount, 0)).toBe(400);
    // Counts follow the excluded portion: 25 of the mixed channel's 100 transactions
    expect(deductions.find((d) => d.id === "deduction-callcenter")?.count).toBe(25);
    expect(waterfall[0].amount - 400).toBe(waterfall[waterfall.length - 1].amount);

    // The finding names the channel with the largest non-revenue amount
    expect(describeRevenueFinding(vm.kpis, vm.channelRows)).toContain("CallCenter/XV");
  });

  it("retrieves DuckDB SQL condition for a channel", () => {
    const ussdCondition = getChannelSqlCondition("USSD 170");
    expect(ussdCondition).toContain("ACCOUNT_LAYER_ID AS INT) = 6");

    const smtCondition = getChannelSqlCondition("SMT");
    expect(smtCondition).toContain("BRAND_D");

    const unknownCondition = getChannelSqlCondition("NonExistentChannel");
    expect(unknownCondition).toBe("N/A");
  });

  describe("Revenu families", () => {
    const families = buildRevenueFamilies([
      { family: "Bill Payment", name: "IZIPAY", isRevenue: true, count: 531, amount: 17804.47 },
      { family: "Bill Payment", name: "ATB", isRevenue: true, count: 1, amount: 21.17 },
      { family: "Fixed by TTCASH", name: "USSD 170", isRevenue: false, count: 4, amount: 40 },
      { family: "Fixed by TTCASH", name: "Espaces TT", isRevenue: true, count: 6, amount: 60 },
    ]);

    it("totals each section and splits Revenu from Non Revenu", () => {
      const bill = families.find((group) => group.id === "bill_payment");
      const recharge = families.find((group) => group.id === "recharge");
      expect({
        bill: [bill?.totalCount, bill?.totalAmount, bill?.nonRevenueAmount],
        recharge: [recharge?.totalCount, recharge?.revenueAmount, recharge?.nonRevenueAmount],
      }).toEqual({
        bill: [532, 17825.64, 0],
        recharge: [10, 60, 40],
      });
    });

    it("exports the spec layout with a TOTAL row per section", () => {
      const lines = buildRevenueSpecCsvLines(families);
      expect(lines).toContain("IZIPAY;531;17804,470;Revenu");
      expect(lines).toContain("TOTAL (tous canaux);532;17825,640;");
    });
  });

  it("builds the flow-chart dataset with channels split by revenue and the exclusion reasons", () => {
    const vm = buildRevenueViewModel(sampleRows);
    const families = buildRevenueFamilies([
      { family: "Bill Payment", name: "SMT", isRevenue: true, count: 80, amount: 1000 },
      { family: "Bill Payment", name: "USSD 170", isRevenue: false, count: 50, amount: 500 },
    ]);
    const dataset = buildRevenueSankeyDataset(
      vm.kpis,
      families,
      buildRevenueWaterfall(vm.kpis, vm.channelRows),
      { total: 7000, success: 5800, refund: 0, declined: 1200 },
    );

    expect({
      gross: dataset.grossAmount,
      bill: dataset.families.find((family) => family.id === "bill_payment")?.channels,
      exclusions: dataset.exclusions.map((reason) => reason.amount),
    }).toEqual({
      gross: 5800,
      bill: [
        { name: "SMT", revenueAmount: 1000, nonRevenueAmount: 0 },
        { name: "USSD 170", revenueAmount: 0, nonRevenueAmount: 500 },
      ],
      exclusions: [500, 100, 200],
    });
  });

  it("finds the period of equal length before the selected one", () => {
    expect({
      week: previousPeriodRange("2026-11-08", "2026-11-14"),
      singleDay: previousPeriodRange("2026-03-01", "2026-03-01"),
      open: previousPeriodRange("", "2026-11-14"),
      reversed: previousPeriodRange("2026-11-14", "2026-11-08"),
      notIso: previousPeriodRange("08/11/2026", "14/11/2026"),
    }).toEqual({
      week: { dateFrom: "2026-11-01", dateTo: "2026-11-07" },
      singleDay: { dateFrom: "2026-02-28", dateTo: "2026-02-28" },
      open: null,
      reversed: null,
      notIso: null,
    });
  });
});
