import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReadingBlock } from "@/features/desktop/screens/OfficeReadingView";
import PowerPointEditingWorkspace from "@/features/desktop/screens/PowerPointEditingWorkspace";

describe("PowerPoint Presentation Mode (Diaporama)", () => {
  const blocks: ReadingBlock[] = [
    {
      file: "ppt/slides/slide1.xml",
      index: 0,
      label: "Titre Slide 1",
      text: "Stratégie Commerciale 2026",
      page: 1,
      heading: true,
    },
    {
      file: "ppt/slides/slide1.xml",
      index: 1,
      label: "Corps Slide 1",
      text: "Développement des canaux digitaux et retail.",
      page: 1,
      heading: false,
    },
    {
      file: "ppt/slides/slide2.xml",
      index: 2,
      label: "Titre Slide 2",
      text: "Objectifs Financiers",
      page: 2,
      heading: true,
    },
    {
      file: "ppt/slides/slide2.xml",
      index: 3,
      label: "Corps Slide 2",
      text: "Croissance de 15% sur le segment B2B.",
      page: 2,
      heading: false,
    },
  ];

  it("renders the Diaporama button in the toolbar", () => {
    render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

    const diaporamaBtn = screen.getByRole("button", { name: "Lancer le diaporama" });
    expect(diaporamaBtn).toBeInTheDocument();
    expect(diaporamaBtn).toHaveTextContent("Diaporama");
  });

  it("opens presentation mode when clicking Diaporama button and closes on Esc", () => {
    render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

    const diaporamaBtn = screen.getByRole("button", { name: "Lancer le diaporama" });
    fireEvent.click(diaporamaBtn);

    const dialog = screen.getByRole("dialog", { name: "Mode Diaporama" });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Stratégie Commerciale 2026")).toBeInTheDocument();

    // Close button
    const closeBtn = within(dialog).getByRole("button", { name: "Quitter le diaporama" });
    fireEvent.click(closeBtn);
    expect(screen.queryByRole("dialog", { name: "Mode Diaporama" })).toBeNull();
  });

  it("navigates slides forward and backward in presentation mode", () => {
    render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Lancer le diaporama" }));
    const dialog = screen.getByRole("dialog", { name: "Mode Diaporama" });

    // Next slide
    const nextButtons = screen.getAllByRole("button", { name: "Diapositive suivante" });
    fireEvent.click(nextButtons[nextButtons.length - 1]);

    expect(within(dialog).getByText("Objectifs Financiers")).toBeInTheDocument();

    // Keydown ArrowLeft to go back
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(within(dialog).getByText("Stratégie Commerciale 2026")).toBeInTheDocument();

    // Escape exits
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Mode Diaporama" })).toBeNull();
  });

  it("toggles presentation mode on F5 keypress", () => {
    render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

    expect(screen.queryByRole("dialog", { name: "Mode Diaporama" })).toBeNull();

    fireEvent.keyDown(window, { key: "F5" });
    expect(screen.getByRole("dialog", { name: "Mode Diaporama" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "F5" });
    expect(screen.queryByRole("dialog", { name: "Mode Diaporama" })).toBeNull();
  });
});
