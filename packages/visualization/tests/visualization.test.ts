import { describe, expect, it } from "vitest";
import {
  DEFAULT_SEED,
  erf,
  mean,
  median,
  mulberry32,
  normalCdf,
  randInt,
  reservoirSampleIndices,
  sampleVariance,
  studentTPValue,
} from "../src/index.js";

describe("visualization stats and rng", () => {
  it("computes basic statistics accurately", () => {
    const data = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(mean(data)).toBe(5);
    expect(median(data)).toBe(4.5);
    expect(sampleVariance(data)).toBe(4.571428571428571);
  });

  it("computes normal CDF and erf functions correctly", () => {
    expect(erf(0)).toBeCloseTo(0, 6);
    expect(normalCdf(0)).toBeCloseTo(0.5, 4);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 2);
    expect(studentTPValue(0, 10)).toBe(1);
  });

  it("provides deterministic pseudo-random numbers with mulberry32", () => {
    const rng1 = mulberry32(12345);
    const rng2 = mulberry32(12345);
    const seq1 = [rng1(), rng1(), rng1()];
    const seq2 = [rng2(), rng2(), rng2()];
    expect(seq1).toEqual(seq2);
    expect(randInt(mulberry32(10), 100)).toBeGreaterThanOrEqual(0);
  });

  it("performs reservoir sampling deterministically", () => {
    const sampled1 = reservoirSampleIndices(100, 5, 42);
    const sampled2 = reservoirSampleIndices(100, 5, 42);
    expect(sampled1).toEqual(sampled2);
    expect(sampled1.length).toBe(5);
  });
});
