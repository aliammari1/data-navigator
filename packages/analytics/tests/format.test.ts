import { describe, expect, it } from "vitest";
import {
  clamp,
  fmtAmount,
  fmtAverageTicket,
  fmtCurrencyDinars,
  fmtDuration,
  fmtN,
  fmtPct,
  movingAverage,
  safeNum,
} from "../src/index.js";

describe("analytics formatting and math", () => {
  it("formats numbers and currency reliably", () => {
    expect(fmtN(1000)).toMatch(/1[\s\u202f]?000/);
    expect(fmtAmount(12.3456)).toMatch(/12,346|12\.346/);
    const dinars = fmtCurrencyDinars(1500);
    expect(dinars.full).toContain("TND");
    expect(dinars.compact).toContain("TND");
  });

  it("handles percentages, durations and average tickets", () => {
    expect(fmtPct(0.05)).toBe("<0,1\u00a0%");
    expect(fmtPct(95.4)).toBe("95,4\u00a0%");
    expect(fmtDuration(500)).toBe("500\u00a0ms");
    expect(fmtDuration(2500)).toBe("2,50\u00a0s");
    expect(fmtAverageTicket(25.5)).toContain("TND");
  });

  it("safely handles numbers, clamping and moving averages", () => {
    expect(safeNum(null)).toBe(0);
    expect(safeNum("42")).toBe(42);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(movingAverage([1, 2, 3, 4, 5], 3)).toEqual([2, 3, 4]);
  });
});
