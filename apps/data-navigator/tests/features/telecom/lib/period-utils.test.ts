import {
  clampPeriodToBounds,
  computePresetRange,
  countPeriodDays,
  formatPeriodLabel,
  stepPeriodRange,
} from "@dn/telecom/domain/period-utils";
import { describe, expect, it } from "vitest";

describe("period-utils", () => {
  it("computes preset ranges clamped to dataset bounds", () => {
    expect(computePresetRange("all", "2026-04-01", "2026-04-30")).toBeNull();
    expect(computePresetRange("last-day", "2026-04-01", "2026-04-30")).toEqual({
      from: "2026-04-30",
      to: "2026-04-30",
    });
    expect(computePresetRange("7d", "2026-04-01", "2026-04-30")).toEqual({
      from: "2026-04-24",
      to: "2026-04-30",
    });
    // Clamps when dataset is shorter than 30 days
    expect(computePresetRange("30d", "2026-04-20", "2026-04-30")).toEqual({
      from: "2026-04-20",
      to: "2026-04-30",
    });
    expect(computePresetRange("current-month", "2026-03-15", "2026-04-12")).toEqual({
      from: "2026-04-01",
      to: "2026-04-12",
    });
  });

  it("clamps or resets stale ranges when switching datasets", () => {
    expect(
      clampPeriodToBounds({ from: "2026-03-01", to: "2026-03-10" }, "2026-04-01", "2026-04-30"),
    ).toBeNull();
    expect(
      clampPeriodToBounds({ from: "2026-03-25", to: "2026-04-05" }, "2026-04-01", "2026-04-30"),
    ).toEqual({ from: "2026-04-01", to: "2026-04-05" });
  });

  it("steps single-day ranges over sparse available days and multi-day ranges by window length", () => {
    const days = ["2026-04-01", "2026-04-03", "2026-04-10"];
    expect(stepPeriodRange({ from: "2026-04-10", to: "2026-04-10" }, -1, days)).toEqual({
      from: "2026-04-03",
      to: "2026-04-03",
    });
    expect(stepPeriodRange({ from: "2026-04-01", to: "2026-04-01" }, -1, days)).toEqual({
      from: "2026-04-01",
      to: "2026-04-01",
    });

    const fullMonth = Array.from(
      { length: 30 },
      (_, i) => `2026-04-${String(i + 1).padStart(2, "0")}`,
    );
    expect(stepPeriodRange({ from: "2026-04-24", to: "2026-04-30" }, -1, fullMonth)).toEqual({
      from: "2026-04-17",
      to: "2026-04-23",
    });
  });

  it("formats French period labels cleanly", () => {
    expect(formatPeriodLabel(null)).toBe("Tout le fichier");
    expect(formatPeriodLabel({ from: "2026-04-15", to: "2026-04-15" })).toBe("15 avr. 2026");
    expect(formatPeriodLabel({ from: "2026-04-01", to: "2026-04-07" })).toBe(
      "1 avr. – 7 avr. 2026 · 7 j",
    );
    expect(countPeriodDays({ from: "2026-04-01", to: "2026-04-07" })).toBe(7);
  });
});
