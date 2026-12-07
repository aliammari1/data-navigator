import { describe, expect, it } from "vitest";
import { createDesktopStore, createShellStore } from "../src/index.js";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    storage: {
      getItem: (name: string) => data.get(name) ?? null,
      setItem: (name: string, value: string) => {
        data.set(name, value);
      },
      removeItem: (name: string) => {
        data.delete(name);
      },
    },
  };
}

const apps = {
  files: { title: "Files", defaultSize: { w: 600, h: 400 }, singleInstance: true },
  notes: { title: "Notes", defaultSize: { w: 500, h: 300 } },
} as const;
const getApp = (appId: string) => apps[appId as keyof typeof apps];

describe("createDesktopStore", () => {
  it("persists under the injected key and omits unknown apps", async () => {
    const { data, storage } = memoryStorage();
    const { useDesktopStore } = createDesktopStore({
      storageKey: "data-navigator-desktop",
      storage,
      getApp,
    });
    expect(useDesktopStore.getState().openApp("missing")).toBeUndefined();
    const first = useDesktopStore.getState().openApp("files");
    const second = useDesktopStore.getState().openApp("files");
    expect(first).toBe(second);
    useDesktopStore.getState().minimizeWindow(first as string);
    await Promise.resolve();
    const persisted = JSON.parse(data.get("data-navigator-desktop") ?? "{}");
    expect({
      version: persisted.version,
      windowCount: useDesktopStore.getState().windows.length,
      minimizedPersisted: persisted.state.windows.map(
        (window: { minimized: boolean }) => window.minimized,
      ),
    }).toEqual({ version: 2, windowCount: 1, minimizedPersisted: [false] });
  });

  it("restores persisted windows without conversion", async () => {
    const { storage } = memoryStorage();
    storage.setItem(
      "data-navigator-desktop",
      JSON.stringify({ state: { windows: [], zCounter: 42, wallpaper: "ink" }, version: 2 }),
    );
    const { useDesktopStore } = createDesktopStore({
      storageKey: "data-navigator-desktop",
      storage,
      getApp,
    });
    await useDesktopStore.persist.rehydrate();
    expect([useDesktopStore.getState().zCounter, useDesktopStore.getState().wallpaper]).toEqual([
      42,
      "ink",
    ]);
  });
});

describe("createShellStore", () => {
  it("persists only layout flags and keeps the reveal journey ephemeral", async () => {
    const { data, storage } = memoryStorage();
    const { useShellStore } = createShellStore({ storageKey: "data-navigator-shell", storage });
    useShellStore.getState().beginWorkspaceReveal("/dashboard");
    useShellStore.getState().toggleSidebar();
    await Promise.resolve();
    expect(JSON.parse(data.get("data-navigator-shell") ?? "{}")).toEqual({
      state: { sidebarCollapsed: true, desktopMode: true },
      version: 1,
    });
  });
});
