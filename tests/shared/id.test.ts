import { describe, expect, it } from "vitest";
import { createId } from "@/shared/id";

describe("createId utility", () => {
  it("generates a random id with default length when prefix is omitted", () => {
    const id = createId();
    expect(typeof id).toBe("string");
    expect(id.length).toBe(10);
    expect(id).toMatch(/^[a-z0-9]{10}$/);
  });

  it("appends prefix with dash by default", () => {
    const id = createId("test");
    expect(id).toMatch(/^test-[a-z0-9]{10}$/);
  });

  it("respects trailing underscores or dashes in prefix", () => {
    const idWithUnderscore = createId("evt_");
    expect(idWithUnderscore).toMatch(/^evt_[a-z0-9]{10}$/);

    const idWithDash = createId("dh-");
    expect(idWithDash).toMatch(/^dh-[a-z0-9]{10}$/);
  });

  it("generates unique values across multiple calls", () => {
    const ids = new Set(Array.from({ length: 50 }, () => createId("item")));
    expect(ids.size).toBe(50);
  });
});
