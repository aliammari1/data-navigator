import { describe, expect, it } from "vitest";
import { InMemoryStorageAdapter } from "../src/index.js";

describe("InMemoryStorageAdapter", () => {
  it("stores, retrieves, and isolates keys by namespace", async () => {
    const storage = new InMemoryStorageAdapter();

    await storage.set("theme", "dark", "settings");
    await storage.set("theme", "light", "reports");

    expect(await storage.get("theme", "settings")).toBe("dark");
    expect(await storage.get("theme", "reports")).toBe("light");

    const settingsKeys = await storage.list("settings");
    expect(settingsKeys).toEqual(["theme"]);

    await storage.delete("theme", "settings");
    expect(await storage.get("theme", "settings")).toBeNull();
    expect(await storage.get("theme", "reports")).toBe("light");
  });
});
