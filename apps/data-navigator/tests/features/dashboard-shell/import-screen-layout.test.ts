import { describe, expect, it } from "vitest";
import { layoutForPhase } from "@/features/dashboard-shell/shell/use-import-screen-layout";

describe("import screen layout", () => {
  it("waits for catalog bootstrap before hero layout", () => {
    expect(layoutForPhase(undefined, 0, false)).toBe("standard");
    expect(layoutForPhase(undefined, 0, true)).toBe("hero");
  });

  it("uses transition during workspace reveal", () => {
    expect(layoutForPhase("revealing", 2, true)).toBe("transition");
  });
});
