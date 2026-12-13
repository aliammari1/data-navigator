import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopContextMenu } from "@/adapters/desktop/desktop-surfaces";

const { addWidget } = vi.hoisted(() => ({ addWidget: vi.fn() }));

vi.mock("@/core/stores/folders-store", () => ({
  useFoldersStore: Object.assign(
    (selector: (state: { folders: unknown[] }) => unknown) => selector({ folders: [] }),
    { getState: () => ({ addFolder: vi.fn() }) },
  ),
}));

vi.mock("@/core/stores/shell-store", () => ({
  useShellStore: { getState: () => ({ setDesktopMode: vi.fn() }) },
}));

vi.mock("@dn/telecom/ui/widgets/widget-registry", () => ({
  widgetSize: () => ({ w: 200, h: 100 }),
}));

vi.mock("@/core/stores/desktop-store", () => ({
  useDesktopFiles: () => [],
  useDesktopStore: { getState: () => ({}) },
  desktopStoreBindings: {
    useDesktopActions: () => ({ addWidget }),
    useDesktopWindows: () => [],
    useInspectorDockSide: () => "left",
    useInspectorOpen: () => false,
    useWallpaper: () => "default",
  },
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
