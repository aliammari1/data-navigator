import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isCollaborationVisible, loadRuntimeMode, useRuntimeMode } from "@/adapters/runtime-mode";

describe("runtime mode", () => {
  beforeEach(() => {
    useRuntimeMode.getState().setMode("offline");
  });

  afterEach(() => {
    // @ts-expect-error clean up mock
    delete window.electronRuntime;
    sessionStorage.removeItem("dn_runtime_mode");
    localStorage.removeItem("dn_runtime_mode");
  });

  it("starts offline and hides collaboration", () => {
    expect(useRuntimeMode.getState().mode).toBe("offline");
    expect(isCollaborationVisible("offline")).toBe(false);
    expect(isCollaborationVisible("online")).toBe(true);
  });

  it("loadRuntimeMode returns offline when window.electronRuntime is missing", async () => {
    const mode = await loadRuntimeMode();
    expect(mode).toBe("offline");
    expect(useRuntimeMode.getState().mode).toBe("offline");
  });

  it("loadRuntimeMode loads online when session storage has online", async () => {
    sessionStorage.setItem("dn_runtime_mode", "online");
    const setMode = vi.fn().mockResolvedValue("online");
    // @ts-expect-error mock window.electronRuntime
    window.electronRuntime = {
      getMode: vi.fn().mockResolvedValue("offline"),
      setMode,
    };

    const mode = await loadRuntimeMode();
    expect(mode).toBe("online");
    expect(useRuntimeMode.getState().mode).toBe("online");
    expect(setMode).toHaveBeenCalledWith("online");
    sessionStorage.removeItem("dn_runtime_mode");
  });

  it("loadRuntimeMode prefers stored offline and syncs electron main", async () => {
    sessionStorage.setItem("dn_runtime_mode", "offline");
    const setMode = vi.fn().mockResolvedValue("offline");
    // @ts-expect-error mock window.electronRuntime
    window.electronRuntime = {
      getMode: vi.fn().mockResolvedValue("online"),
      setMode,
    };

    const mode = await loadRuntimeMode();
    expect(mode).toBe("offline");
    expect(setMode).toHaveBeenCalledWith("offline");
    sessionStorage.removeItem("dn_runtime_mode");
  });

  it("does not restore online from legacy localStorage on a new session", async () => {
    localStorage.setItem("dn_runtime_mode", "online");
    const mode = await loadRuntimeMode();
    expect(mode).toBe("offline");
    expect(localStorage.getItem("dn_runtime_mode")).toBeNull();
    sessionStorage.removeItem("dn_runtime_mode");
  });

  it("loadRuntimeMode falls back to offline when electronRuntime throws", async () => {
    // @ts-expect-error mock window.electronRuntime
    window.electronRuntime = {
      getMode: vi.fn().mockRejectedValue(new Error("bridge failure")),
    };

    const mode = await loadRuntimeMode();
    expect(mode).toBe("offline");
    expect(useRuntimeMode.getState().mode).toBe("offline");
  });

  it("setRuntimeMode throws and preserves state when bridge.setMode rejects", async () => {
    useRuntimeMode.getState().setMode("online");
    sessionStorage.setItem("dn_runtime_mode", "online");

    // @ts-expect-error mock window.electronRuntime
    window.electronRuntime = {
      setMode: vi.fn().mockRejectedValue(new Error("IPC failed")),
    };

    const { setRuntimeMode } = await import("@/adapters/runtime-mode");
    await expect(setRuntimeMode("offline")).rejects.toThrow("IPC failed");
    expect(useRuntimeMode.getState().mode).toBe("online");
    expect(sessionStorage.getItem("dn_runtime_mode")).toBe("online");
  });

  it("setRuntimeMode commits state when bridge.setMode resolves", async () => {
    // @ts-expect-error mock window.electronRuntime
    window.electronRuntime = {
      setMode: vi.fn().mockResolvedValue("online"),
    };

    const { setRuntimeMode } = await import("@/adapters/runtime-mode");
    const result = await setRuntimeMode("online");
    expect(result).toBe("online");
    expect(useRuntimeMode.getState().mode).toBe("online");
    expect(sessionStorage.getItem("dn_runtime_mode")).toBe("online");
  });

  it("setLocalRuntimeMode updates the renderer without calling the native bridge", async () => {
    const setMode = vi.fn();
    // @ts-expect-error mock window.electronRuntime
    window.electronRuntime = { setMode };

    const { setLocalRuntimeMode } = await import("@/adapters/runtime-mode");
    setLocalRuntimeMode("online");

    expect(useRuntimeMode.getState().mode).toBe("online");
    expect(sessionStorage.getItem("dn_runtime_mode")).toBe("online");
    expect(setMode).not.toHaveBeenCalled();
  });
});
