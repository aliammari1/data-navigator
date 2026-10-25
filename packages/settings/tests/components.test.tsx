import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsView } from "../src/components/SettingsView.js";
import { StorageSettingsPanel } from "../src/components/StorageSettingsPanel.js";
import { ThemeSettingsPanel } from "../src/components/ThemeSettingsPanel.js";

afterEach(() => {
  cleanup();
});

describe("SettingsView", () => {
  const tabs = [
    { id: "general", label: "General" },
    { id: "appearance", label: "Appearance" },
  ];

  it("renders tabs and switches active tab on click", () => {
    const handleTabChange = vi.fn();
    render(
      <SettingsView tabs={tabs} activeTab="general" onTabChange={handleTabChange}>
        <div>General Content</div>
      </SettingsView>,
    );

    expect(screen.getByText("General Content")).toBeDefined();
    const appearanceTab = screen.getByTestId("settings-tab-appearance");
    fireEvent.click(appearanceTab);
    expect(handleTabChange).toHaveBeenCalledWith("appearance");
  });
});

describe("ThemeSettingsPanel", () => {
  it("triggers theme and motion changes", () => {
    const handleChange = vi.fn();
    render(
      <ThemeSettingsPanel
        settings={{ theme: "system", fontSize: 14, reduceMotion: false }}
        onChange={handleChange}
      />,
    );

    const darkBtn = screen.getByTestId("theme-option-dark");
    fireEvent.click(darkBtn);
    expect(handleChange).toHaveBeenCalledWith({ theme: "dark" });

    const toggle = screen.getByTestId("reduce-motion-toggle");
    fireEvent.click(toggle);
    expect(handleChange).toHaveBeenCalledWith({ reduceMotion: true });
  });
});

describe("StorageSettingsPanel", () => {
  it("renders usage and triggers clear cache", () => {
    const handleClear = vi.fn();
    render(
      <StorageSettingsPanel
        usedBytes={1024 * 1024 * 10}
        totalBytes={1024 * 1024 * 100}
        onClearCache={handleClear}
      />,
    );

    expect(screen.getByText(/Used: 10(\.0)? MB/i)).toBeDefined();
    const clearBtn = screen.getByTestId("clear-cache-btn");
    fireEvent.click(clearBtn);
    expect(handleClear).toHaveBeenCalled();
  });
});
