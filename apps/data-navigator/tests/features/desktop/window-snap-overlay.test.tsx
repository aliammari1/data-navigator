import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SnapOverlay } from "@/features/desktop/components/snap-overlay";
import type { SnapViewport } from "@/features/desktop/core/snap";

describe("Milestone 46: Desktop Multi-Window Snap Zones Visual Guide / Overlay", () => {
  const viewport: SnapViewport = {
    width: 1200,
    height: 800,
    top: 32,
    bottom: 96,
    left: 0,
    right: 0,
  };

  it("does not render guide overlay or ghost when not dragging and no zone active", () => {
    const { container } = render(
      <SnapOverlay zone={null} viewport={viewport} isDragging={false} />,
    );

    expect(screen.queryByTestId("desktop-snap-guide-overlay")).not.toBeInTheDocument();
    expect(screen.queryByTestId("snap-active-ghost")).not.toBeInTheDocument();
  });

  it("renders all perimeter snap zone guides when isDragging is true", () => {
    render(<SnapOverlay zone={null} viewport={viewport} isDragging={true} />);

    const overlay = screen.getByTestId("desktop-snap-guide-overlay");
    expect(overlay).toBeInTheDocument();

    // Verify all 7 visual drop zone guides are present
    expect(screen.getByTestId("snap-guide-zone-maximize")).toHaveTextContent("Plein écran (Haut)");
    expect(screen.getByTestId("snap-guide-zone-left")).toHaveTextContent("Gauche 50%");
    expect(screen.getByTestId("snap-guide-zone-right")).toHaveTextContent("Droite 50%");
    expect(screen.getByTestId("snap-guide-zone-topLeft")).toHaveTextContent("Coin H-G (25%)");
    expect(screen.getByTestId("snap-guide-zone-topRight")).toHaveTextContent("Coin H-D (25%)");
    expect(screen.getByTestId("snap-guide-zone-bottomLeft")).toHaveTextContent("Coin B-G (25%)");
    expect(screen.getByTestId("snap-guide-zone-bottomRight")).toHaveTextContent("Coin B-D (25%)");
  });

  it("dynamically highlights active hovered snap zone and renders ghost preview", () => {
    render(<SnapOverlay zone="left" viewport={viewport} isDragging={true} />);

    // Left zone highlighted
    const leftGuide = screen.getByTestId("snap-guide-zone-left");
    expect(leftGuide).toHaveAttribute("data-active", "true");
    expect(leftGuide.className).toContain("bg-orange-500");

    // Right zone not highlighted
    const rightGuide = screen.getByTestId("snap-guide-zone-right");
    expect(rightGuide).toHaveAttribute("data-active", "false");

    // Ghost preview rendered with left half geometry (w = 600, h = 800 - 32 - 96 = 672)
    const ghost = screen.getByTestId("snap-active-ghost");
    expect(ghost).toBeInTheDocument();
    expect(ghost.style.left).toBe("8px"); // x(0) + 8
    expect(ghost.style.width).toBe("584px"); // w(600) - 16
  });

  it("highlights maximize zone and expands ghost preview to full viewport", () => {
    render(<SnapOverlay zone="maximize" viewport={viewport} isDragging={true} />);

    const maxGuide = screen.getByTestId("snap-guide-zone-maximize");
    expect(maxGuide).toHaveAttribute("data-active", "true");

    const ghost = screen.getByTestId("snap-active-ghost");
    expect(ghost).toBeInTheDocument();
    expect(ghost.style.width).toBe("1184px"); // 1200 - 16
  });

  it("highlights corner quadrant zones correctly", () => {
    const { rerender } = render(
      <SnapOverlay zone="topRight" viewport={viewport} isDragging={true} />,
    );

    expect(screen.getByTestId("snap-guide-zone-topRight")).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("snap-guide-zone-topLeft")).toHaveAttribute("data-active", "false");

    rerender(<SnapOverlay zone="bottomLeft" viewport={viewport} isDragging={true} />);
    expect(screen.getByTestId("snap-guide-zone-bottomLeft")).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("snap-guide-zone-topRight")).toHaveAttribute("data-active", "false");
  });
});
