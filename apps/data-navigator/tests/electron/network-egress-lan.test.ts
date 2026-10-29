import { describe, expect, it, vi } from "vitest";
import { shouldAllowRendererRequest } from "../../electron/network-egress";

describe("renderer egress LAN transport", () => {
  it("blocks plaintext ws:// to private LAN hosts in Online mode", () => {
    expect(
      shouldAllowRendererRequest("ws://192.168.1.50:4444", "online", "http://127.0.0.1:3000"),
    ).toBe(false);
  });

  it("allows wss:// to private LAN hosts in Online mode", () => {
    expect(
      shouldAllowRendererRequest("wss://192.168.1.50:4444", "online", "http://127.0.0.1:3000"),
    ).toBe(true);
  });

  it("allows ws:// when DN_COLLAB_ALLOW_INSECURE_WS=1", () => {
    vi.stubEnv("DN_COLLAB_ALLOW_INSECURE_WS", "1");
    expect(
      shouldAllowRendererRequest("ws://192.168.1.50:4444", "online", "http://127.0.0.1:3000"),
    ).toBe(true);
    vi.unstubAllEnvs();
  });
});
