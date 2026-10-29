import { describe, expect, it } from "vitest";
import { getInstallOwnerUserId } from "@/server/install-owner";

describe("install-owner", () => {
  it("getInstallOwnerUserId returns null or a string", () => {
    const id = getInstallOwnerUserId();
    expect(id === null || typeof id === "string").toBe(true);
  });
});
