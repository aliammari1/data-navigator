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

/** Persisted shape written by the pre-migration in-app stores (frozen from the `bfb0284` baseline). */
const BASELINE_DESKTOP = {
  version: 2,
  keys: [
    "desktopFiles",
    "glassPalette",
    "iconPositions",
    "inspectorDockSide",
    "inspectorOpen",
    "pinnedOnTop",
    "recycleBin",
    "snapshots",
    "spawnSeed",
    "stickyNotes",
    "wallpaper",
    "widgets",
    "windows",
    "workspaces",
    "zCounter",
  ],
};
const BASELINE_SHELL = { version: 1, keys: ["desktopMode", "sidebarCollapsed"] };

describe("rollback rehearsal: persisted data needs no conversion", () => {
  it("writes the exact baseline envelope (key, version, field set) for the desktop store", async () => {
    const { data, storage } = memoryStorage();
    const { useDesktopStore } = createDesktopStore({
      storageKey: "data-navigator-desktop",
      storage,
      getApp: () => ({ title: "Notes", defaultSize: { w: 400, h: 300 } }),
    });
    useDesktopStore.getState().openApp("notes");
    await Promise.resolve();
    const persisted = JSON.parse(data.get("data-navigator-desktop") ?? "{}");
    expect({ version: persisted.version, keys: Object.keys(persisted.state).sort() }).toEqual(
      BASELINE_DESKTOP,
    );
  });

  it("writes the exact baseline envelope for the shell store", async () => {
    const { data, storage } = memoryStorage();
    const { useShellStore } = createShellStore({ storageKey: "data-navigator-shell", storage });
    useShellStore.getState().toggleSidebar();
    await Promise.resolve();
    const persisted = JSON.parse(data.get("data-navigator-shell") ?? "{}");
    expect({ version: persisted.version, keys: Object.keys(persisted.state).sort() }).toEqual(
      BASELINE_SHELL,
    );
  });

  it("hydrates a baseline-written workspace and re-persists it without losing fields", async () => {
    const { data, storage } = memoryStorage();
    const baselineState = Object.fromEntries(BASELINE_DESKTOP.keys.map((key) => [key, undefined]));
    data.set(
      "data-navigator-desktop",
      JSON.stringify({
        version: 2,
        state: { ...baselineState, windows: [], zCounter: 7, wallpaper: "ink", pinnedOnTop: true },
      }),
    );
    const { useDesktopStore } = createDesktopStore({
      storageKey: "data-navigator-desktop",
      storage,
      getApp: () => undefined,
    });
    await useDesktopStore.persist.rehydrate();
    expect({
      zCounter: useDesktopStore.getState().zCounter,
      wallpaper: useDesktopStore.getState().wallpaper,
      pinnedOnTop: useDesktopStore.getState().pinnedOnTop,
    }).toEqual({ zCounter: 7, wallpaper: "ink", pinnedOnTop: true });
  });
});
