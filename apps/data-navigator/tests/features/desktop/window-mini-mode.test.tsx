import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WindowFrame } from "@/features/desktop/components/window-frame";
import type { DesktopWindow } from "@/features/desktop/core/types";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

vi.mock("next/dynamic", () => ({
  default: () => () => <div data-testid="mock-app-screen">Screen Content</div>,
}));

describe("Desktop Window Floating Mini-Mode & Window Pinning", () => {
  const sampleWindow: DesktopWindow = {
    id: "win-test-mini-1",
    appId: "sticky-notes",
    title: "Bloc-notes Rapide",
    x: 150,
    y: 120,
    w: 640,
    h: 420,
    z: 10,
    minimized: false,
    maximized: false,
  };

  beforeEach(() => {
    useDesktopStore.setState({
      windows: [sampleWindow],
      pinnedOnTop: [],
    });
  });

  it("toggles mini-mode in desktop store, saves geometry, and auto-pins on top", () => {
    // 1. Enter mini mode
    useDesktopStore.getState().toggleMiniMode(sampleWindow.id);

    let updatedWin = useDesktopStore.getState().windows.find((w) => w.id === sampleWindow.id)!;
    expect(updatedWin.miniMode).toBe(true);
    expect(updatedWin.w).toBe(320);
    expect(updatedWin.h).toBe(240);
    expect(updatedWin.preMiniRect).toEqual({ x: 150, y: 120, w: 640, h: 420 });
    // Check that it automatically pinned on top
    expect(useDesktopStore.getState().pinnedOnTop).toContain(sampleWindow.id);

    // 2. Exit mini mode
    useDesktopStore.getState().toggleMiniMode(sampleWindow.id);

    updatedWin = useDesktopStore.getState().windows.find((w) => w.id === sampleWindow.id)!;
    expect(updatedWin.miniMode).toBe(false);
    expect(updatedWin.w).toBe(640);
    expect(updatedWin.h).toBe(420);
    expect(updatedWin.x).toBe(150);
    expect(updatedWin.y).toBe(120);
    expect(updatedWin.preMiniRect).toBeUndefined();
  });

  it("toggles window pinning via togglePinOnTop action", () => {
    expect(useDesktopStore.getState().pinnedOnTop).not.toContain(sampleWindow.id);

    useDesktopStore.getState().togglePinOnTop(sampleWindow.id);
    expect(useDesktopStore.getState().pinnedOnTop).toContain(sampleWindow.id);

    useDesktopStore.getState().togglePinOnTop(sampleWindow.id);
    expect(useDesktopStore.getState().pinnedOnTop).not.toContain(sampleWindow.id);
  });

  it("renders mini-mode button in WindowFrame and interacts correctly", () => {
    const { rerender } = render(<WindowFrame win={sampleWindow} />);

    const miniBtn = screen.getByTestId(`window-mini-mode-btn-${sampleWindow.id}`);
    expect(miniBtn).toBeInTheDocument();
    expect(miniBtn).toHaveAttribute("aria-pressed", "false");
    expect(miniBtn).toHaveAttribute("title", "Mode mini-fenêtre flottante");

    // Click to enter mini mode
    fireEvent.click(miniBtn);

    const winInStore = useDesktopStore.getState().windows.find((w) => w.id === sampleWindow.id)!;
    expect(winInStore.miniMode).toBe(true);

    // Re-render with updated window state
    rerender(<WindowFrame win={winInStore} />);

    const updatedMiniBtn = screen.getByTestId(`window-mini-mode-btn-${sampleWindow.id}`);
    expect(updatedMiniBtn).toHaveAttribute("aria-pressed", "true");
    expect(updatedMiniBtn).toHaveAttribute("title", "Quitter le mini-mode");
  });
});
