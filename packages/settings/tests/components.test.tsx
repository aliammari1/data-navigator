import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NullDisplayField, NumberSetting } from "../src/components/SettingsControls.js";
import { SettingsEffects } from "../src/components/SettingsEffects.js";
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

describe("SettingsControls", () => {
  it("commits valid numeric settings on blur and reverts invalid drafts", () => {
    const onCommit = vi.fn();
    render(
      <NumberSetting
        field="duckdbWorkers"
        value={4}
        onCommit={onCommit}
        ariaLabel="DuckDB workers"
      />,
    );

    const input = screen.getByLabelText("DuckDB workers") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "6" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith(6);

    fireEvent.change(input, { target: { value: "999" } });
    fireEvent.blur(input);
    expect(input.value).toBe("4");
  });

  it("commits valid null display strings on blur", () => {
    const onCommit = vi.fn();
    render(<NullDisplayField value="—" onCommit={onCommit} />);

    const input = screen.getByDisplayValue("—") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "N/A" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith("N/A");
  });
});

describe("SettingsEffects", () => {
  it("applies accent and density CSS tokens to documentElement and reconciles theme", () => {
    localStorage.setItem("theme", "light");
    const onApplyTheme = vi.fn();
    const onSyncStoreTheme = vi.fn();
    const onApplySettings = vi.fn();

    render(
      <SettingsEffects
        appearance={{
          theme: "dark",
          accentColor: "emerald",
          density: "compact",
          animationsEnabled: true,
          compactNumbers: false,
        }}
        performance={{
          duckdbWorkers: 4,
          maxMemoryMB: 512,
          virtualizeThreshold: 500,
          cacheQueries: true,
          enableWASMStreaming: true,
        }}
        resolvedTheme="light"
        onApplyTheme={onApplyTheme}
        onSyncStoreTheme={onSyncStoreTheme}
        onApplySettings={onApplySettings}
      />,
    );

    expect(onSyncStoreTheme).toHaveBeenCalledWith("light");
    expect(onApplySettings).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.accent).toBe("emerald");
    expect(document.documentElement.dataset.density).toBe("compact");
    localStorage.removeItem("theme");
  });
});
