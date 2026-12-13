// @vitest-environment jsdom
import { CommandPalette, createNavSearch } from "@dn/desktop/ui";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Table2 } from "lucide-react";
import { afterEach, describe, expect, test, vi } from "vitest";

const items = [
  {
    title: "Dossiers",
    href: "/dashboard/folders",
    icon: Table2,
    description: "Catalogue",
    keywords: ["folders"],
  },
  { title: "Paramètres", href: "/dashboard/settings", icon: Table2, description: "Réglages" },
];

// jsdom does not implement scrollIntoView, which cmdk calls for the selected item.
Element.prototype.scrollIntoView = () => {};

afterEach(() => cleanup());

describe("@dn/desktop command palette", () => {
  test("createNavSearch ranks by title/keywords and returns all items for an empty query", () => {
    const search = createNavSearch(items);
    expect({
      all: search("").map((item) => item.href),
      ranked: search("folders").map((item) => item.href),
    }).toEqual({
      all: ["/dashboard/folders", "/dashboard/settings"],
      ranked: ["/dashboard/folders"],
    });
  });

  test("routes selections through host callbacks and hides the catalog when not browsable", () => {
    const search = createNavSearch(items);
    const onNavigate = vi.fn();
    const onSelectDataset = vi.fn();
    const props = {
      open: true,
      onClose: vi.fn(),
      searchPages: search,
      datasets: [{ id: "d1", name: "Ventes", format: "csv", rowCount: 3 }],
      folders: [],
      onNavigate,
      onSelectDataset,
      onOpenFolder: vi.fn(),
      onCycleTheme: vi.fn(),
    };
    const { rerender } = render(<CommandPalette {...props} canBrowseCatalog />);
    fireEvent.click(screen.getByText("Ventes"));
    fireEvent.click(screen.getByText("Paramètres"));
    expect({
      dataset: onSelectDataset.mock.calls,
      page: onNavigate.mock.calls[0]?.[0].href,
    }).toEqual({
      dataset: [["d1"]],
      page: "/dashboard/settings",
    });
    rerender(<CommandPalette {...props} canBrowseCatalog={false} />);
    expect(screen.queryByText("Ventes")).toBeNull();
  });
});
