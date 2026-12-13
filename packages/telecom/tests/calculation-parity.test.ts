import { describe, expect, test } from "vitest";
import {
  aggregateMetrics,
  calculateAverageTicket,
  calculateStatusPercentages,
  calculateSuccessRate,
  splitTotalByWeights,
} from "../src/domain/telecom-math";

describe("telecom calculation parity (synthetic, deterministic)", () => {
  test("report calculations keep their frozen outputs", () => {
    const items = [
      { total: 100, success: 80, declined: 15, refund: 5, amount: 4000, instance: 0, submitted: 0 },
      { total: 50, success: 25, declined: 20, refund: 5, amount: 1000, instance: 0, submitted: 0 },
    ];
    expect({
      aggregate: aggregateMetrics(items),
      successRate: calculateSuccessRate(105, 150),
      averageTicket: calculateAverageTicket(5000, 105, 150),
      percentages: calculateStatusPercentages({
        total: 150,
        success: 105,
        declined: 35,
        refund: 10,
        instance: 0,
        submitted: 0,
      }),
      split: splitTotalByWeights(100, [1, 1, 1]),
    }).toMatchInlineSnapshot(`
      {
        "aggregate": {
          "amount": 5000,
          "declined": 35,
          "instance": 0,
          "refund": 10,
          "submitted": 0,
          "success": 105,
          "total": 150,
        },
        "averageTicket": 47.61904761904762,
        "percentages": {
          "pDeclined": 23.333333333333332,
          "pInstance": 0,
          "pRefund": 6.666666666666667,
          "pSubmitted": 0,
          "pSuccess": 70,
        },
        "split": [
          34,
          33,
          33,
        ],
        "successRate": 70,
      }
    `);
  });
});
