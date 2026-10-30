import { describe, expect, it } from "vitest";
import {
  clampNumericSetting,
  parseNullDisplay,
  parseNumericSetting,
  SettingsBackupSchema,
  SettingsExportEnvelopeSchema,
  ThemeSchema,
} from "../src/index.js";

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

  it("applies the production null-display length limit", () => {
    expect(parseNullDisplay("12345678")).toEqual({ success: true, value: "12345678" });
    expect(parseNullDisplay("123456789")).toEqual({ success: false });
  });

  it("validates known backup fields and permits future fields", () => {
    expect(SettingsBackupSchema.safeParse({ theme: "dark", future: true }).success).toBe(true);
    expect(SettingsBackupSchema.safeParse({ theme: "invalid" }).success).toBe(false);
    expect(SettingsExportEnvelopeSchema.safeParse({ settings: { key: 1 } }).success).toBe(true);
  });
});
