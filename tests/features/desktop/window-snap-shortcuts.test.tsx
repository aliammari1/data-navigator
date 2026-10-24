import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WindowFrame } from "@/features/desktop/components/window-frame";
import type { DesktopWindow } from "@/features/desktop/core/types";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

vi.mock("next/dynamic", () => ({
  default: () => () => <div data-testid="mock-app-screen">Screen Content</div>,
}));

describe("Window Frame Snap Keyboard Shortcuts", () => {
  const sampleWindow: DesktopWindow = {
    id: "win-test-1",
    appId: "notes",
    title: "Test Window",
    x: 100,
    y: 100,
    w: 600,
    h: 400,
    z: 10,
    minimized: false,
    maximized: false,
  };

  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1200,
    });
    Object.defineProperty(window, "innerHeight", {
      writable: true,
      configurable: true,
      value: 800,
    });

    useDesktopStore.setState({
      windows: [sampleWindow],
      pinnedOnTop: [],
    });
  });

  it("snaps focused window to left half on Alt + ArrowLeft", () => {
    render(<WindowFrame win={sampleWindow} />);

    fireEvent.keyDown(window, {
      key: "ArrowLeft",
      altKey: true,
    });

    const updated = useDesktopStore.getState().windows.find((w) => w.id === "win-test-1");
    expect(updated).toBeDefined();
    expect(updated?.x).toBe(0);
    expect(updated?.w).toBe(600); // 1200 / 2
  });

  it("snaps focused window to right half on Alt + ArrowRight", () => {
    render(<WindowFrame win={sampleWindow} />);

    fireEvent.keyDown(window, {
      key: "ArrowRight",
      altKey: true,
    });

    const updated = useDesktopStore.getState().windows.find((w) => w.id === "win-test-1");
    expect(updated).toBeDefined();
    expect(updated?.x).toBe(600); // right half starts at 600
    expect(updated?.w).toBe(600);
  });

  it("maximizes window on Alt + ArrowUp", () => {
    render(<WindowFrame win={sampleWindow} />);

    fireEvent.keyDown(window, {
      key: "ArrowUp",
      altKey: true,
    });

    const updated = useDesktopStore.getState().windows.find((w) => w.id === "win-test-1");
    expect(updated?.maximized).toBe(true);
  });

  it("restores maximized window or minimizes window on Alt + ArrowDown", () => {
    // 1. When maximized, Alt+ArrowDown restores it
    useDesktopStore.setState({
      windows: [{ ...sampleWindow, maximized: true, restore: { x: 100, y: 100, w: 600, h: 400 } }],
    });
    const { rerender } = render(
      <WindowFrame
        win={{ ...sampleWindow, maximized: true, restore: { x: 100, y: 100, w: 600, h: 400 } }}
      />,
    );

    fireEvent.keyDown(window, {
      key: "ArrowDown",
      altKey: true,
    });

    let updated = useDesktopStore.getState().windows.find((w) => w.id === "win-test-1");
    expect(updated?.maximized).toBe(false);

    // 2. When not maximized, Alt+ArrowDown minimizes it
    rerender(<WindowFrame win={{ ...sampleWindow, maximized: false }} />);
    fireEvent.keyDown(window, {
      key: "ArrowDown",
      altKey: true,
    });

    updated = useDesktopStore.getState().windows.find((w) => w.id === "win-test-1");
    expect(updated?.minimized).toBe(true);
  });

  it("does not intercept plain Alt + ArrowLeft when focus is in an input field", () => {
    render(
      <div>
        <WindowFrame win={sampleWindow} />
        <input data-testid="test-input" type="text" />
      </div>,
    );

    const input = document.querySelector('input[data-testid="test-input"]') as HTMLInputElement;
    input.focus();

    // Fire on the input element
    fireEvent.keyDown(input, {
      key: "ArrowLeft",
      altKey: true,
    });

    // Window position should not have changed
    const updated = useDesktopStore.getState().windows.find((w) => w.id === "win-test-1");
    expect(updated?.x).toBe(100);
    expect(updated?.w).toBe(600);
  });
});
