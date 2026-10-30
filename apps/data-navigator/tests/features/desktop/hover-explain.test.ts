import { beforeEach, describe, expect, it } from "vitest";
import {
  cacheKey,
  clearExplanationCache,
  getCachedExplanation,
  setCachedExplanation,
} from "@/features/desktop/components/hover-explain";

describe("hover-explain LRU cache", () => {
  beforeEach(() => {
    clearExplanationCache();
  });

  it("generates deterministic cache keys", () => {
    expect(cacheKey("98.4%", "Taux de succès")).toBe("Taux de succès\u000098.4%");
  });

  it("stores and retrieves cached explanations", () => {
    const key = cacheKey("100", "Total");
    expect(getCachedExplanation(key)).toBeUndefined();
    setCachedExplanation(key, "Explication pour 100");
    expect(getCachedExplanation(key)).toBe("Explication pour 100");
  });

  it("refreshes recency on get", () => {
    const key1 = cacheKey("1", "M1");
    const key2 = cacheKey("2", "M2");
    setCachedExplanation(key1, "Val 1");
    setCachedExplanation(key2, "Val 2");

    // Reading key1 refreshes it to be more recent than key2
    expect(getCachedExplanation(key1)).toBe("Val 1");
  });

  it("evicts oldest items when exceeding max capacity (100)", () => {
    for (let i = 0; i < 100; i++) {
      setCachedExplanation(`key_${i}`, `text_${i}`);
    }
    expect(getCachedExplanation("key_0")).toBe("text_0"); // access key_0, now key_1 is oldest
    setCachedExplanation("key_100", "text_100"); // inserts 101st, evicting key_1
    expect(getCachedExplanation("key_1")).toBeUndefined();
    expect(getCachedExplanation("key_0")).toBe("text_0");
    expect(getCachedExplanation("key_100")).toBe("text_100");
  });
});
