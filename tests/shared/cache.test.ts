import { describe, expect, it } from "vitest";
import { LRUCache } from "@/shared/cache";

describe("LRUCache", () => {
  it("rejects non-positive maxSize", () => {
    expect(() => new LRUCache(0)).toThrow(RangeError);
    expect(() => new LRUCache(-5)).toThrow(RangeError);
  });

  it("stores and retrieves items within bounds", () => {
    const cache = new LRUCache<string, number>(3);
    expect(cache.size).toBe(0);

    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.size).toBe(2);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBeUndefined();
  });

  it("evicts the least recently used item when capacity is exceeded", () => {
    const cache = new LRUCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);

    // Evicts "a" because "b" is more recent
    cache.set("c", 3);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBe(3);
    expect(cache.size).toBe(2);
  });

  it("refreshes recency upon get", () => {
    const cache = new LRUCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);

    // Read "a" so "b" becomes the oldest
    expect(cache.get("a")).toBe(1);

    cache.set("c", 3);
    expect(cache.get("b")).toBeUndefined(); // "b" evicted
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });

  it("peek reads without refreshing recency", () => {
    const cache = new LRUCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);

    // Peek "a" -> does NOT refresh recency
    expect(cache.peek("a")).toBe(1);

    cache.set("c", 3);
    expect(cache.get("a")).toBeUndefined(); // "a" was still the oldest and evicted!
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBe(3);
  });

  it("updates existing keys without increasing size", () => {
    const cache = new LRUCache<string, number>(2);
    cache.set("a", 1);
    cache.set("a", 10);
    expect(cache.size).toBe(1);
    expect(cache.get("a")).toBe(10);
  });

  it("clears and deletes correctly", () => {
    const cache = new LRUCache<string, string>(3);
    cache.set("x", "1");
    cache.set("y", "2");

    expect(cache.delete("x")).toBe(true);
    expect(cache.has("x")).toBe(false);
    expect(cache.delete("x")).toBe(false);

    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.get("y")).toBeUndefined();
  });

  it("iterates over keys, values, and entries", () => {
    const cache = new LRUCache<string, number>(3);
    cache.set("k1", 100);
    cache.set("k2", 200);

    expect(Array.from(cache.keys())).toEqual(["k1", "k2"]);
    expect(Array.from(cache.values())).toEqual([100, 200]);
    expect(Array.from(cache.entries())).toEqual([
      ["k1", 100],
      ["k2", 200],
    ]);
  });
});
