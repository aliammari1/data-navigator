import { describe, expect, it } from "vitest";
import type { ParsedData } from "../src/index";
import { formatBytes } from "../src/index";

describe("portable core contracts", () => {
  it("formats a fractional data size for application displays", () => {
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(Number.NaN)).toBe("—");
  });

  it("represents parsed rows without a native runtime", () => {
    const parsed: ParsedData = { id: "1", fileId: "f", columns: ["name"], rows: [{ name: "A" }] };
    expect(parsed.rows[0]?.name).toBe("A");
  });
});
