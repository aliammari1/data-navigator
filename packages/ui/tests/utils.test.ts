import { cn } from "@dn/ui/utils";
import { describe, expect, it } from "vitest";

describe("server-safe class utility export", () => {
  it("merges conflicting classes without importing client components", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });
});
