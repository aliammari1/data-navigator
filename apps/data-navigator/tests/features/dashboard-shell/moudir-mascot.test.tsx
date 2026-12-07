// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { MoudirMascot } from "@/adapters/desktop/mascot";

const mockPush = vi.fn();
const mockSetTheme = vi.fn();

vi.mock("@/adapters/routing/host-navigation", () => ({
  useHostPathname: () => "/dashboard/moudir",
  useHostRouter: () => ({ push: mockPush }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "dark", setTheme: mockSetTheme }),
}));

vi.mock("@/adapters/auth/dashboard-access", () => ({
  useDashboardAccess: () => ({ role: "admin", permissions: { canUpload: true } }),
}));

describe("MoudirMascot", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockSetTheme.mockClear();
    window.localStorage.clear();
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
    if (!globalThis.ResizeObserver) {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  test("portals directly into document.body so filtered/overflow-hidden shells cannot clip it", () => {
    const { container } = render(
      <div data-testid="filtered-shell" style={{ filter: "blur(0px)", overflow: "hidden" }}>
        <MoudirMascot />
      </div>,
    );

    const mascotButton = screen.getByRole("button", { name: /Moudir/i });
    expect(container.contains(mascotButton)).toBe(false);
    expect(document.body.contains(mascotButton)).toBe(true);
  });

  test("toggles the Moudir copilot dialog on click and Ctrl+J", () => {
    render(<MoudirMascot />);

    const mascotButton = screen.getByRole("button", { name: /Moudir/i });
    expect(mascotButton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("dialog", { name: /Moudir/i })).toBeNull();

    fireEvent.click(mascotButton);
    expect(mascotButton.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: /Moudir/i })).toBeTruthy();

    fireEvent.keyDown(window, { key: "j", ctrlKey: true });
    expect(mascotButton.getAttribute("aria-expanded")).toBe("false");
  });

  test("opens the quick menu on right-click and restores Moudir via Ctrl+J after hiding", () => {
    render(<MoudirMascot />);

    const mascotButton = screen.getByRole("button", { name: /Moudir/i });
    fireEvent.contextMenu(mascotButton);

    const hideItem = screen.getByRole("menuitem", { name: /Masquer pour la session/i });
    fireEvent.click(hideItem);

    expect(screen.queryByRole("button", { name: /Moudir/i })).toBeNull();

    fireEvent.keyDown(window, { key: "j", ctrlKey: true });
    expect(screen.getByRole("button", { name: /Moudir/i })).toBeTruthy();
  });

  test("executes suggestion and quick-setting items when clicked inside the Ctrl+J dialog", () => {
    render(<MoudirMascot />);

    fireEvent.keyDown(window, { key: "j", ctrlKey: true });
    const explainItem = screen.getByRole("option", { name: /Expliquer ce que je vois/i });
    expect(explainItem.className).toContain("cursor-pointer");

    fireEvent.click(explainItem);
    expect(mockPush).toHaveBeenCalledWith("/dashboard/moudir");

    fireEvent.keyDown(window, { key: "j", ctrlKey: true });
    const themeItem = screen.getByRole("option", { name: /Passer en thème clair/i });
    fireEvent.click(themeItem);
    expect(mockSetTheme).toHaveBeenCalledWith("light");
  });
});
