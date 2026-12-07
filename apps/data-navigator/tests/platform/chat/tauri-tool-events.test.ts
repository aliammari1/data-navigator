import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatToolEvent } from "@/adapters/chat/chat-session-adapter";
import { installTauriDesktopBridge } from "@/adapters/desktop/tauri-bridge";

const listen = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/event", () => ({ listen }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: vi.fn() }));

describe("Tauri chat tool events", () => {
  afterEach(() => {
    delete (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
    delete (window as Window & { __DN_TAURI_BRIDGE_INSTALLED__?: boolean })
      .__DN_TAURI_BRIDGE_INSTALLED__;
    window.electronChatSession = undefined;
    vi.clearAllMocks();
  });

  it("delivers only matching requests and removes a late listener after unsubscribe", async () => {
    let deliver: (event: { payload: { requestId: string; event: ChatToolEvent } }) => void =
      () => {};
    let register: (unlisten: () => void) => void = () => {};
    const unsubscribe = vi.fn();
    listen.mockImplementation((_name, callback) => {
      deliver = callback;
      return new Promise((resolve) => {
        register = resolve;
      });
    });
    (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__ = {};
    installTauriDesktopBridge();
    const callback = vi.fn();
    const bridge = window.electronChatSession;
    if (!bridge) throw new Error("Chat bridge was not installed");
    const stop = bridge.onTool("one", callback);
    const event: ChatToolEvent = {
      name: "get_schema",
      params: {},
      resultSummary: "ok",
      durationMs: 1,
    };
    deliver({ payload: { requestId: "other", event } });
    deliver({ payload: { requestId: "one", event } });
    stop();
    deliver({ payload: { requestId: "one", event } });
    register(unsubscribe);
    await Promise.resolve();
    expect(callback).toHaveBeenCalledExactlyOnceWith(event);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
