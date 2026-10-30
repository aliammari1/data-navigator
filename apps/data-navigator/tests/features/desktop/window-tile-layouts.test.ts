import { beforeEach, describe, expect, it } from "vitest";
import { windowGroup } from "@/features/desktop/core/menu/universal";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Desktop Window Layout Presets (Split Screen & Quad Grid)", () => {
  const canvas = { w: 1200, h: 800 };

  beforeEach(() => {
    useDesktopStore.setState({
      windows: [
        {
          id: "win-1",
          appId: "word",
          title: "Document 1",
          x: 50,
          y: 50,
          w: 400,
          h: 300,
          z: 1,
          minimized: false,
          maximized: false,
        },
        {
          id: "win-2",
          appId: "excel",
          title: "Feuille 2",
          x: 100,
          y: 100,
          w: 400,
          h: 300,
          z: 2,
          minimized: false,
          maximized: false,
        },
        {
          id: "win-3",
          appId: "powerpoint",
          title: "Diapos 3",
          x: 150,
          y: 150,
          w: 400,
          h: 300,
          z: 3,
          minimized: false,
          maximized: false,
        },
        {
          id: "win-4",
          appId: "files",
          title: "Explorateur 4",
          x: 200,
          y: 200,
          w: 400,
          h: 300,
          z: 4,
          minimized: false,
          maximized: false,
        },
      ],
      zCounter: 10,
    });
  });

  it("tiles windows horizontally 50/50 side by side", () => {
    useDesktopStore.getState().tileLayout("split-horizontal", canvas);

    const windows = useDesktopStore.getState().windows;
    const w1 = windows.find((w) => w.id === "win-1")!;
    const w2 = windows.find((w) => w.id === "win-2")!;

    // Left half
    expect(w1.x).toBe(8);
    expect(w1.w).toBe(Math.floor((1200 - 24) / 2));
    expect(w1.h).toBe(800 - 16);

    // Right half
    expect(w2.x).toBe(8 * 2 + Math.floor((1200 - 24) / 2));
    expect(w2.w).toBe(Math.floor((1200 - 24) / 2));
    expect(w2.h).toBe(800 - 16);
  });

  it("tiles windows vertically 50/50 top and bottom", () => {
    useDesktopStore.getState().tileLayout("split-vertical", canvas);

    const windows = useDesktopStore.getState().windows;
    const w1 = windows.find((w) => w.id === "win-1")!;
    const w2 = windows.find((w) => w.id === "win-2")!;

    // Top half
    expect(w1.y).toBe(8);
    expect(w1.w).toBe(1200 - 16);
    expect(w1.h).toBe(Math.floor((800 - 24) / 2));

    // Bottom half
    expect(w2.y).toBe(8 * 2 + Math.floor((800 - 24) / 2));
    expect(w2.w).toBe(1200 - 16);
    expect(w2.h).toBe(Math.floor((800 - 24) / 2));
  });

  it("tiles windows into a 2x2 quad grid", () => {
    useDesktopStore.getState().tileLayout("quad", canvas);

    const windows = useDesktopStore.getState().windows;
    const [w1, w2, w3, w4] = [
      windows.find((w) => w.id === "win-1")!,
      windows.find((w) => w.id === "win-2")!,
      windows.find((w) => w.id === "win-3")!,
      windows.find((w) => w.id === "win-4")!,
    ];

    const halfW = Math.floor((1200 - 24) / 2);
    const halfH = Math.floor((800 - 24) / 2);

    // Top-Left
    expect(w1.x).toBe(8);
    expect(w1.y).toBe(8);
    expect(w1.w).toBe(halfW);
    expect(w1.h).toBe(halfH);

    // Top-Right
    expect(w2.x).toBe(16 + halfW);
    expect(w2.y).toBe(8);

    // Bottom-Left
    expect(w3.x).toBe(8);
    expect(w3.y).toBe(16 + halfH);

    // Bottom-Right
    expect(w4.x).toBe(16 + halfW);
    expect(w4.y).toBe(16 + halfH);
  });

  it("tiles windows into three vertical columns", () => {
    useDesktopStore.getState().tileLayout("thirds", canvas);

    const windows = useDesktopStore.getState().windows;
    const [w1, w2, w3] = [
      windows.find((w) => w.id === "win-1")!,
      windows.find((w) => w.id === "win-2")!,
      windows.find((w) => w.id === "win-3")!,
    ];

    const thirdW = Math.floor((1200 - 32) / 3);

    expect(w1.x).toBe(8);
    expect(w1.w).toBe(thirdW);

    expect(w2.x).toBe(8 + 1 * (thirdW + 8));
    expect(w2.w).toBe(thirdW);

    expect(w3.x).toBe(8 + 2 * (thirdW + 8));
    expect(w3.w).toBe(thirdW);
  });

  it("exposes the window-layouts submenu with all 5 arrangement options in windowGroup", () => {
    const mockCtx = {
      windowId: "win-1",
      appId: "word",
      title: "Document 1",
      hue: 200,
      isMaximized: false,
      isPinnedOnTop: false,
      pages: [],
      activePageId: null,
      closeWindow: () => {},
      minimizeWindow: () => {},
      toggleMaximize: () => {},
      togglePinOnTop: () => {},
      snapshot: () => {},
      openApp: () => {},
      cascadeArrange: () => {},
      tileLayout: () => {},
      closeAll: () => {},
      exitDesktop: () => {},
      askMoudir: () => {},
      theme: "dark",
      setTheme: () => {},
      wallpaper: "default" as any,
      setWallpaper: () => {},
      glassPalette: "sand" as any,
      setGlassPalette: () => {},
      command: () => {},
      setActivePage: () => {},
    };

    const group = windowGroup(mockCtx);
    const layoutSubmenu = group.items.find((item) => item.id === "window-layouts");

    expect(layoutSubmenu).toBeDefined();
    expect(layoutSubmenu?.kind).toBe("submenu");

    if (layoutSubmenu && layoutSubmenu.kind === "submenu") {
      const ids = layoutSubmenu.items.map((i) => i.id);
      expect(ids).toContain("layout-split-h");
      expect(ids).toContain("layout-split-v");
      expect(ids).toContain("layout-quad");
      expect(ids).toContain("layout-thirds");
      expect(ids).toContain("layout-cascade");
    }
  });
});
