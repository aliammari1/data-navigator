import { describe, expect, it } from "vitest";
import {
  cascadeWindowPosition,
  clampWindowRect,
  computeMaximizedRect,
} from "../src/domain/geometry.js";

describe("Desktop Shell Geometry", () => {
  const boundary = { width: 1200, height: 800 };

  it("computes maximized rectangle fitting usable screen space", () => {
    const rect = computeMaximizedRect(boundary);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(0);
    expect(rect.w).toBe(1200);
    expect(rect.h).toBe(800 - 28 - 80);
  });

  it("cascades sequential windows predictably", () => {
    const win0 = cascadeWindowPosition(0, boundary, 400, 300);
    const win1 = cascadeWindowPosition(1, boundary, 400, 300);

    expect(win0.x).toBe(40);
    expect(win0.y).toBe(30);

    expect(win1.x).toBe(40 + 32);
    expect(win1.y).toBe(30 + 32);
  });

  it("clamps oversized window within canvas boundaries", () => {
    const clamped = clampWindowRect({ x: 1100, y: 700, w: 500, h: 500 }, boundary);

    expect(clamped.x + clamped.w).toBeLessThanOrEqual(1200);
    expect(clamped.y + clamped.h).toBeLessThanOrEqual(800 - 28 - 80);
  });
});
