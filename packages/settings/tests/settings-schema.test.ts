import { describe, expect, it } from "vitest";
import { clampNumericSetting, parseNumericSetting, ThemeSchema } from "../src/index.js";

describe("Settings Schema & Clamping", () => {
  it("validates themes strictly", () => {
    expect(ThemeSchema.safeParse("dark").success).toBe(true);
    expect(ThemeSchema.safeParse("light").success).toBe(true);
    expect(ThemeSchema.safeParse("invalid-theme").success).toBe(false);
  });

  it("clamps out-of-range numeric settings to secure fallbacks", () => {
    // defaultRowLimit min is 100, max is 1_000_000, fallback is 10_000
    expect(clampNumericSetting("defaultRowLimit", 5000)).toBe(5000);
    expect(clampNumericSetting("defaultRowLimit", -10)).toBe(10000);
    expect(clampNumericSetting("defaultRowLimit", "not-a-number")).toBe(10000);
  });

  it("parses numeric setting with explicit error indication", () => {
    expect(parseNumericSetting("duckdbWorkers", 4)).toEqual({
      success: true,
      value: 4,
    });
    expect(parseNumericSetting("duckdbWorkers", 128)).toEqual({
      success: false,
    });
  });
});
