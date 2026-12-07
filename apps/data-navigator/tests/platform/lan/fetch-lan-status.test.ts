import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLanStatusFromSidecar } from "@/adapters/lan/fetch-lan-status";
import { isPrivateLanHost } from "@/adapters/lan/private-lan-host";

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it("disables redirects and aborts oversized streaming responses", async () => {
    const chunk = new Uint8Array(100 * 1024);
    let reads = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        reads += 1;
        controller.enqueue(chunk);
        if (reads >= 5) controller.close();
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchLanStatusFromSidecar("http://192.168.1.10:4000")).rejects.toThrow(
      /too large/i,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://192.168.1.10:4000/lan/status",
      expect.objectContaining({ redirect: "error" }),
    );
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.signal?.aborted).toBe(true);
  });
});
