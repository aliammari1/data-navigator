import { describe, expect, it } from "vitest";
import { fetchLanStatusFromSidecar } from "@/platform/lan/fetch-lan-status";
import { isPrivateLanHost } from "@/platform/lan/private-lan-host";

describe("private LAN host guard", () => {
  it("accepts RFC1918 and loopback targets", () => {
    expect(isPrivateLanHost("192.168.1.10")).toBe(true);
    expect(isPrivateLanHost("10.0.0.5")).toBe(true);
    expect(isPrivateLanHost("127.0.0.1")).toBe(true);
  });

  it("rejects public hosts", () => {
    expect(isPrivateLanHost("8.8.8.8")).toBe(false);
    expect(isPrivateLanHost("example.com")).toBe(false);
  });
});

describe("fetchLanStatusFromSidecar", () => {
  it("rejects non-LAN URLs before fetch", async () => {
    await expect(fetchLanStatusFromSidecar("https://example.com:1234")).rejects.toThrow(
      /private LAN/i,
    );
  });
});
