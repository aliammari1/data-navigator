import { describe, expect, it } from "vitest";
import { computeLinearTrendline, detectOutliersIQR } from "../src/domain/chart-math.js";

describe("Chart Math Helpers", () => {
  it("computes deterministic trendline coordinates via least-squares", () => {
    const values = [10, 20, 30, 40, 50];
    const trend = computeLinearTrendline(values);
    expect(trend).toEqual([10, 20, 30, 40, 50]);
  });

  it("identifies extreme outliers using IQR boundaries", () => {
    const normalWithSpike = [10, 11, 10, 12, 11, 10, 11, 100];
    const outliers = detectOutliersIQR(normalWithSpike);
    expect(outliers[outliers.length - 1]).toBe(true);
    expect(outliers[0]).toBe(false);
  });
});
