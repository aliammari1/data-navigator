import { describe, expect, it } from "vitest";
import { nullRateFromSummary, numberOrUndefined } from "../src/index";

describe("portable DuckDB summary conversion", () => {
  it("coerces bigint counts and rejects unparseable counts", () => {
    expect(numberOrUndefined(12n)).toBe(12);
    expect(numberOrUndefined("unknown")).toBeUndefined();
  });

  it("normalizes and clamps percentages", () => {
    expect(nullRateFromSummary("12.5%")).toBe(0.125);
    expect(nullRateFromSummary(250)).toBe(1);
  });
});
