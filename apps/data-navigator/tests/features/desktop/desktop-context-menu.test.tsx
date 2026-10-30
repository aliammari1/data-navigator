import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopContextMenu } from "@/features/desktop/components/desktop-context-menu";

const { addWidget } = vi.hoisted(() => ({ addWidget: vi.fn() }));

vi.mock("@/core/stores/folders-store", () => ({
  useFoldersActions: () => ({ addFolder: vi.fn() }),
  useFoldersStore: (selector: (state: { folders: unknown[] }) => unknown) =>
    selector({ folders: [] }),
}));

vi.mock("@/features/dashboard-shell/shell/shell-store", () => ({
  useShellActions: () => ({ setDesktopMode: vi.fn() }),
}));

vi.mock("@/features/desktop/components/widgets/widget-registry", () => ({
  widgetSize: () => ({ w: 200, h: 100 }),
}));

vi.mock("@/features/desktop/store/desktop-store", () => ({
  useDesktopActions: () => ({ addWidget }),
  useDesktopWindows: () => [],
  useInspectorDockSide: () => "left",
  useInspectorOpen: () => false,
  useWallpaper: () => "default",
  WALLPAPERS: [],
}));

describe("DesktopContextMenu widget submenu", () => {
  beforeEach(() => addWidget.mockClear());

  it("opens on click outside the scrolling menu and adds the selected widget", () => {
    const onClose = vi.fn();
    render(<DesktopContextMenu menu={{ x: 100, y: 100 }} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: /Ajouter un widget/i }));
    const submenu = screen.getByRole("menu", { name: "Widgets" });
    expect(submenu.parentElement).toBe(document.body);

    fireEvent.click(screen.getByRole("menuitem", { name: "KPI" }));
    expect(addWidget).toHaveBeenCalledWith({
      type: "kpi",
      config: {},
      x: 100,
      y: 100,
    });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
