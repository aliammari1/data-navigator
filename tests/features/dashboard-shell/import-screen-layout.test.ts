import { describe, expect, it } from "vitest";
import type { WorkspaceRevealPhase } from "@/features/dashboard-shell/shell/first-import-journey";

function layoutForPhase(
  phase: WorkspaceRevealPhase | undefined,
  datasetCount: number,
  catalogBootstrapped: boolean,
): "hero" | "transition" | "standard" {
  if (!catalogBootstrapped) return "standard";
  if (phase === "celebrating") return "hero";
  if (phase === "revealing") return "transition";
  if (phase === "settled") return "standard";
  if (datasetCount === 0) return "hero";
  return "standard";
}

describe("import screen layout", () => {
  it("waits for catalog bootstrap before hero layout", () => {
    expect(layoutForPhase(undefined, 0, false)).toBe("standard");
    expect(layoutForPhase(undefined, 0, true)).toBe("hero");
  });

  it("uses transition during workspace reveal", () => {
    expect(layoutForPhase("revealing", 2, true)).toBe("transition");
  });
});
