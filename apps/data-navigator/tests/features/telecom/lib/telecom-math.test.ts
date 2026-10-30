import { describe, expect, it } from "vitest";
import {
  aggregateMetrics,
  calculateAverageTicket,
  calculateStatusPercentages,
  calculateSuccessRate,
  splitTotalByWeights,
} from "@/features/telecom/lib/telecom-math";

describe("telecom-math utilities", () => {
  describe("aggregateMetrics", () => {
    it("aggregates an empty array safely", () => {
      const res = aggregateMetrics([]);
      expect(res).toEqual({
        total: 0,
        success: 0,
        declined: 0,
        instance: 0,
        refund: 0,
        submitted: 0,
        amount: 0,
      });
    });

    it("aggregates multiple items in a single pass", () => {
      const items = [
        {
          total: 100,
          success: 80,
          declined: 10,
          instance: 5,
          refund: 3,
          submitted: 2,
          amount: 1500.5,
        },
        {
          total: 200,
          success: 180,
          declined: 15,
          instance: 3,
          refund: 1,
          submitted: 1,
          amount: 2500.25,
        },
      ];

      const res = aggregateMetrics(items);
      expect(res.total).toBe(300);
      expect(res.success).toBe(260);
      expect(res.declined).toBe(25);
      expect(res.instance).toBe(8);
      expect(res.refund).toBe(4);
      expect(res.submitted).toBe(3);
      expect(res.amount).toBe(4000.75);
    });
  });

  describe("calculateSuccessRate", () => {
    it("returns 0 for non-positive totals", () => {
      expect(calculateSuccessRate(10, 0)).toBe(0);
      expect(calculateSuccessRate(10, -5)).toBe(0);
    });

    it("clamps percentages between 0 and 100", () => {
      expect(calculateSuccessRate(85, 100)).toBe(85);
      expect(calculateSuccessRate(120, 100)).toBe(100);
      expect(calculateSuccessRate(-5, 100)).toBe(0);
    });
  });

  describe("calculateAverageTicket", () => {
    it("divides amount by success transactions when success > 0", () => {
      expect(calculateAverageTicket(1000, 20, 25)).toBe(50);
    });

    it("falls back to amount / total when success is 0", () => {
      expect(calculateAverageTicket(500, 0, 10)).toBe(50);
    });

    it("returns 0 when both success and total are 0", () => {
      expect(calculateAverageTicket(500, 0, 0)).toBe(0);
    });
  });

  describe("calculateStatusPercentages", () => {
    it("returns all zeros for zero total", () => {
      const res = calculateStatusPercentages({
        total: 0,
        success: 0,
        declined: 0,
        instance: 0,
      });
      expect(res).toEqual({
        pSuccess: 0,
        pDeclined: 0,
        pInstance: 0,
        pRefund: 0,
        pSubmitted: 0,
      });
    });

    it("correctly computes percentages for all 5 statuses summing to 100%", () => {
      const res = calculateStatusPercentages({
        total: 1000,
        success: 850,
        declined: 80,
        instance: 40,
        refund: 20,
        submitted: 10,
      });

      expect(res.pSuccess).toBe(85);
      expect(res.pDeclined).toBe(8);
      expect(res.pInstance).toBe(4);
      expect(res.pRefund).toBe(2);
      expect(res.pSubmitted).toBe(1);

      const sum = res.pSuccess + res.pDeclined + res.pInstance + res.pRefund + res.pSubmitted;
      expect(sum).toBe(100);
    });
  });

  describe("splitTotalByWeights", () => {
    it("handles empty and single weight arrays", () => {
      expect(splitTotalByWeights(100, [])).toEqual([]);
      expect(splitTotalByWeights(100, [1])).toEqual([100]);
    });

    it("preserves exact sums with zero rounding drift", () => {
      const total = 1003;
      const weights = [0.3333, 0.3333, 0.3334];
      const parts = splitTotalByWeights(total, weights);

      expect(parts).toHaveLength(3);
      const sum = parts.reduce((a, b) => a + b, 0);
      expect(sum).toBe(total);
    });
  });
});
