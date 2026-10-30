import { describe, expect, it } from "vitest";
import { detectOutliersIQR } from "../src/chart-math.js";

describe("Chart Math Helpers", () => {
  it("identifies extreme outliers using IQR boundaries", () => {
    const normalWithSpike = [10, 11, 10, 12, 11, 10, 11, 100];
    const outliers = detectOutliersIQR(normalWithSpike);
    expect(outliers[outliers.length - 1]).toBe(true);
    expect(outliers[0]).toBe(false);
  });
});
