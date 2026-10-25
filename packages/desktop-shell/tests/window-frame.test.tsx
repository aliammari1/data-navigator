import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { WindowFrame } from "../src/components/WindowFrame.js";
import type { DesktopWindow } from "../src/contracts/index.js";

describe("WindowFrame Component", () => {
  const mockWindow: DesktopWindow = {
    id: "win-test-1",
    appId: "analytics",
    title: "Global Churn Analytics",
    x: 100,
    y: 80,
    w: 500,
    h: 350,
    z: 10,
    minimized: false,
    maximized: false,
  };

  it("renders window chrome, title, and responds to control actions", () => {
    const onClose = vi.fn();
    const onMinimize = vi.fn();
    const onMaximize = vi.fn();

    render(
      <WindowFrame
        window={mockWindow}
        isActive={true}
        onClose={onClose}
        onMinimize={onMinimize}
        onMaximize={onMaximize}
      >
        <div data-testid="app-content">Analytics Grid</div>
      </WindowFrame>,
    );

    expect(screen.getByText("Global Churn Analytics")).toBeDefined();
    expect(screen.getByTestId("app-content")).toBeDefined();

    fireEvent.click(screen.getByTestId("window-close-btn"));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("window-minimize-btn"));
    expect(onMinimize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("window-maximize-btn"));
    expect(onMaximize).toHaveBeenCalledTimes(1);
  });

  it("hides completely when minimized", () => {
    cleanup();
    render(
      <WindowFrame window={{ ...mockWindow, minimized: true }}>
        <div>Hidden Content</div>
      </WindowFrame>,
    );

    expect(screen.queryByTestId(`window-frame-${mockWindow.id}`)).toBeNull();
  });
});
