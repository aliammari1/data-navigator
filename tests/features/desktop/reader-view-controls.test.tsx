// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReaderViewControls } from "@/features/desktop/components/ReaderViewControls";

describe("ReaderViewControls", () => {
  it("offers navigation, focus, view presets, and shortcut help", () => {
    const back = vi.fn();
    const forward = vi.fn();
    const onFocusChange = vi.fn();
    const onPresetChange = vi.fn();
    render(
      <ReaderViewControls
        canBack
        canForward={false}
        onBack={back}
        onForward={forward}
        focused={false}
        onFocusChange={onFocusChange}
        preset="comfortable"
        onPresetChange={onPresetChange}
        shortcuts={[{ keys: "Ctrl+F", label: "Rechercher" }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Position précédente" }));
    expect(back).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Position suivante" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Activer le mode concentration" }));
    expect(onFocusChange).toHaveBeenCalledWith(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Densité de l’affichage" }), {
      target: { value: "compact" },
    });
    expect(onPresetChange).toHaveBeenCalledWith("compact");
    fireEvent.click(screen.getByRole("button", { name: "Raccourcis clavier" }));
    expect(screen.getByText("Ctrl+F")).toBeInTheDocument();
  });

  it("opens shortcut help with ? while the reader has focus", () => {
    render(
      <div data-office-reader>
        <button type="button">Document</button>
        <ReaderViewControls
          canBack={false}
          canForward={false}
          onBack={() => {}}
          onForward={() => {}}
          focused={false}
          onFocusChange={() => {}}
          preset="comfortable"
          onPresetChange={() => {}}
          shortcuts={[{ keys: "Esc", label: "Quitter" }]}
        />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: "Document" }), { key: "?" });
    expect(screen.getByText("Esc")).toBeInTheDocument();
  });
});
