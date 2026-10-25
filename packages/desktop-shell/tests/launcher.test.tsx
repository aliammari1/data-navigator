import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DesktopLauncher } from "../src/components/DesktopLauncher.js";

afterEach(() => {
  cleanup();
});

describe("DesktopLauncher", () => {
  const apps = [
    { id: "telecom", title: "Telecom Analytics", description: "Monitor CDR trends" },
    { id: "folders", title: "Data Catalog", description: "File and dataset explorer" },
  ];

  it("filters apps by title and launches selection", () => {
    const handleLaunch = vi.fn();
    const handleClose = vi.fn();

    render(
      <DesktopLauncher isOpen={true} apps={apps} onLaunch={handleLaunch} onClose={handleClose} />,
    );

    expect(screen.getByText("Telecom Analytics")).toBeDefined();
    expect(screen.getByText("Data Catalog")).toBeDefined();

    const input = screen.getByTestId("launcher-search-input");
    fireEvent.change(input, { target: { value: "Catalog" } });

    expect(screen.queryByText("Telecom Analytics")).toBeNull();
    expect(screen.getByText("Data Catalog")).toBeDefined();

    const appBtn = screen.getByTestId("launch-app-folders");
    fireEvent.click(appBtn);
    expect(handleLaunch).toHaveBeenCalledWith("folders");
    expect(handleClose).toHaveBeenCalled();
  });
});
