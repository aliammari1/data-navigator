import { describe, expect, it } from "vitest";
import {
  assertOnlineMode,
  shouldAllowRendererRequest,
  shouldOpenExternalUrl,
} from "../../electron/security";

describe("runtime network policy", () => {
  it("blocks network actions while Offline mode is active", () => {
    expect(() => assertOnlineMode("offline", "Model download")).toThrow(/Online mode/);
    expect(() => assertOnlineMode("online", "Model download")).not.toThrow();
  });

  it("never opens external URLs from the shell", () => {
    expect(shouldOpenExternalUrl("https://example.com/path", "online")).toBe(false);
    expect(shouldOpenExternalUrl("https://example.com/path", "offline")).toBe(false);
  });

  it("keeps renderer requests on loopback; LAN only in Online mode", () => {
    const origin = "http://127.0.0.1:30123";
    expect(shouldAllowRendererRequest(`${origin}/dashboard`, "offline", origin)).toBe(true);
    expect(shouldAllowRendererRequest("http://localhost:30123/api/auth", "offline", origin)).toBe(
      true,
    );
    expect(shouldAllowRendererRequest("https://example.com/data", "offline", origin)).toBe(false);
    expect(shouldAllowRendererRequest("ws://192.168.1.2:1234", "offline", origin)).toBe(false);
    expect(shouldAllowRendererRequest("http://127.0.0.1:30124/", "offline", origin)).toBe(false);
    expect(shouldAllowRendererRequest("file:///etc/passwd", "offline", origin)).toBe(false);
    expect(shouldAllowRendererRequest("blob:local", "offline", origin)).toBe(true);
    expect(shouldAllowRendererRequest("ws://localhost:30123/_next/hmr", "offline", origin)).toBe(
      true,
    );
    expect(
      shouldAllowRendererRequest(
        "devtools://devtools/bundled/devtools_app.html",
        "offline",
        origin,
      ),
    ).toBe(true);
    expect(
      shouldAllowRendererRequest(
        "chrome-extension://fmkadmapgofadopljbjfkapdkoienihi/main.html",
        "offline",
        origin,
      ),
    ).toBe(true);
    expect(shouldAllowRendererRequest("https://example.com/data", "online", origin)).toBe(false);
    expect(shouldAllowRendererRequest("wss://192.168.1.2:1234", "online", origin)).toBe(true);
    expect(shouldAllowRendererRequest("wss://192.168.1.2:1234", "offline", origin)).toBe(false);

    // IPv6 link-local and ULA
    expect(shouldAllowRendererRequest("wss://[fe80::1]:1234", "online", origin)).toBe(true);
    expect(shouldAllowRendererRequest("wss://[fe80::1]:1234", "offline", origin)).toBe(false);
    expect(shouldAllowRendererRequest("wss://[fd00::1]:1234", "online", origin)).toBe(true);
    expect(shouldAllowRendererRequest("wss://[fd00::1]:1234", "offline", origin)).toBe(false);
    // Public IPv6 blocked even in online mode
    expect(shouldAllowRendererRequest("https://[2001:db8::1]:1234", "online", origin)).toBe(false);
  });
});
