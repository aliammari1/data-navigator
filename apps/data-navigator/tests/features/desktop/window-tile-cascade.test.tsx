import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopContextMenu } from "@/features/desktop/components/desktop-context-menu";
import { Dock } from "@/features/desktop/components/dock";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Desktop Multi-Window Auto-Tile & Cascade Layout Actions", () => {
  beforeEach(() => {
    useDesktopStore.setState({
      windows: [
        {
          id: "win-1",
          appId: "telecom",
          title: "Télécom Analytics",
          x: 50,
          y: 50,
          w: 600,
          h: 400,
          z: 1,
          minimized: false,
          maximized: false,
        },
        {
          id: "win-2",
          appId: "home",
          title: "Accueil",
          x: 100,
          y: 100,
          w: 500,
          h: 350,
          z: 2,
          minimized: false,
          maximized: false,
        },
      ],
      showDesktopMinimizedIds: [],
    });
  });

  describe("Store actions: autoTile", () => {
    it("tiles 2 windows side-by-side without overlap", () => {
      const parent = { w: 1200, h: 800 };
      useDesktopStore.getState().autoTile(parent);

      const windows = useDesktopStore.getState().windows;
      expect(windows.length).toBe(2);

      // Window 1: left half
      expect(windows[0].x).toBe(8);
      expect(windows[0].y).toBe(8);
      expect(windows[0].w).toBe(Math.floor((1200 - 8 * 3) / 2));

      // Window 2: right half
      expect(windows[1].x).toBe(8 + windows[0].w + 8);
      expect(windows[1].y).toBe(8);
      expect(windows[1].w).toBe(windows[0].w);
    });

    it("tiles 4 windows in a 2x2 quadrant matrix", () => {
      useDesktopStore.setState({
        windows: [
          {
            id: "w1",
            appId: "a",
            title: "A",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            z: 1,
            minimized: false,
            maximized: false,
          },
          {
            id: "w2",
            appId: "b",
            title: "B",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            z: 2,
            minimized: false,
            maximized: false,
          },
          {
            id: "w3",
            appId: "c",
            title: "C",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            z: 3,
            minimized: false,
            maximized: false,
          },
          {
            id: "w4",
            appId: "d",
            title: "D",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            z: 4,
            minimized: false,
            maximized: false,
          },
        ],
      });

      const parent = { w: 1000, h: 600 };
      useDesktopStore.getState().autoTile(parent);

      const [w1, w2, w3, w4] = useDesktopStore.getState().windows;
      const expectedW = Math.floor((1000 - 8 * 3) / 2);
      const expectedH = Math.floor((600 - 8 * 3) / 2);

      expect(w1.w).toBe(expectedW);
      expect(w1.h).toBe(expectedH);
      expect(w1.x).toBe(8);
      expect(w1.y).toBe(8);

      // Top right
      expect(w2.x).toBe(8 + expectedW + 8);
      expect(w2.y).toBe(8);

      // Bottom left
      expect(w3.x).toBe(8);
      expect(w3.y).toBe(8 + expectedH + 8);

      // Bottom right
      expect(w4.x).toBe(8 + expectedW + 8);
      expect(w4.y).toBe(8 + expectedH + 8);
    });
  });

  describe("Store actions: minimizeAll, restoreAll, toggleShowDesktop", () => {
    it("minimizes all windows and remembers their IDs", () => {
      const store = useDesktopStore.getState();
      expect(store.windows.every((w) => !w.minimized)).toBe(true);

      store.minimizeAll();

      const stateAfter = useDesktopStore.getState();
      expect(stateAfter.windows.every((w) => w.minimized)).toBe(true);
      expect(stateAfter.showDesktopMinimizedIds).toEqual(["win-1", "win-2"]);
    });

    it("restores previously minimized windows", () => {
      const store = useDesktopStore.getState();
      store.minimizeAll();
      expect(useDesktopStore.getState().windows.every((w) => w.minimized)).toBe(true);

      store.restoreAll();
      expect(useDesktopStore.getState().windows.every((w) => !w.minimized)).toBe(true);
    });

    it("toggles between minimizeAll and restoreAll via toggleShowDesktop", () => {
      const store = useDesktopStore.getState();

      // Initially windows are visible -> toggle minimizes all
      store.toggleShowDesktop();
      expect(useDesktopStore.getState().windows.every((w) => w.minimized)).toBe(true);

      // Now all are minimized -> toggle restores all
      store.toggleShowDesktop();
      expect(useDesktopStore.getState().windows.every((w) => !w.minimized)).toBe(true);
    });
  });

  describe("UI integration: DesktopContextMenu & Dock", () => {
    it("triggers autoTile from DesktopContextMenu", () => {
      const onClose = vi.fn();
      render(<DesktopContextMenu menu={{ x: 100, y: 100 }} onClose={onClose} />);

      const autoTileBtn = screen.getByTestId("context-menu-auto-tile");
      expect(autoTileBtn).toBeInTheDocument();
      expect(autoTileBtn).toHaveTextContent(/Disposer en mosaïque/i);

      fireEvent.click(autoTileBtn);
      expect(onClose).toHaveBeenCalled();
    });

    it("triggers toggleShowDesktop from DesktopContextMenu", () => {
      const onClose = vi.fn();
      render(<DesktopContextMenu menu={{ x: 100, y: 100 }} onClose={onClose} />);

      const showDesktopBtn = screen.getByTestId("context-menu-toggle-show-desktop");
      expect(showDesktopBtn).toBeInTheDocument();
      expect(showDesktopBtn).toHaveTextContent(/Afficher le bureau/i);

      fireEvent.click(showDesktopBtn);
      expect(onClose).toHaveBeenCalled();
      expect(useDesktopStore.getState().windows.every((w) => w.minimized)).toBe(true);
    });

    it("triggers toggleShowDesktop from Dock button", () => {
      render(<Dock />);

      const dockBtn = screen.getByTestId("dock-show-desktop-btn");
      expect(dockBtn).toBeInTheDocument();

      // Click to show desktop (minimize all)
      fireEvent.click(dockBtn);
      expect(useDesktopStore.getState().windows.every((w) => w.minimized)).toBe(true);

      // Click again to restore
      fireEvent.click(dockBtn);
      expect(useDesktopStore.getState().windows.every((w) => !w.minimized)).toBe(true);
    });
  });
});
