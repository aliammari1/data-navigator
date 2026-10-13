import { describe, expect, it } from "vitest";
import { formatCanalDate, isoDaysAgo } from "@/features/telecom/lib/canal-dates";

describe("canal date controls", () => {
  it("builds presets from the local calendar date without UTC conversion", () => {
    const localMidnight = new Date(2026, 9, 5, 0, 30);
    localMidnight.toISOString = () => {
      throw new Error("UTC conversion must not be used for calendar dates");
    };

    expect(isoDaysAgo(0, localMidnight)).toBe("2026-10-05");
    expect(isoDaysAgo(1, localMidnight)).toBe("2026-10-04");
  });

  it("displays ISO date inputs in French day/month/year order", () => {
    expect(formatCanalDate("2026-10-05")).toBe("05/10/2026");
    expect(formatCanalDate("")).toBe("...");
  });
});
