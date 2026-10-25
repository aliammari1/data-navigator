import { PluginRegistry } from "@dn/plugin-sdk";
import { describe, expect, it } from "vitest";
import { SettingsView } from "../src/components/SettingsView.js";
import {
  SettingsView as ReExportedSettingsView,
  settingsPluginDescriptor,
} from "../src/plugin/index.js";

describe("settingsPluginDescriptor", () => {
  it("has valid metadata and descriptor integrity", () => {
    expect(settingsPluginDescriptor.id).toBe("settings");
    expect(settingsPluginDescriptor.name).toBe("Settings");
    expect(settingsPluginDescriptor.version).toBe("1.0.0");
    expect(settingsPluginDescriptor.description).toBe(
      "Application preferences, theme, and storage settings",
    );
  });

  it("defines screen contribution with SettingsView and aligned dashboard route", () => {
    const screens = settingsPluginDescriptor.contributions?.screens;
    expect(screens).toBeDefined();
    expect(Array.isArray(screens)).toBe(true);
    expect(screens?.length).toBeGreaterThan(0);

    const settingsScreen = screens?.find((s) => s.id === "settings.view");
    expect(settingsScreen).toBeDefined();
    expect(settingsScreen?.title).toBe("Settings");
    expect(settingsScreen?.route).toBe("/dashboard/settings");
    expect(settingsScreen?.icon).toBe("Settings");
    expect(settingsScreen?.component).toBe(SettingsView);
    expect(settingsScreen?.order).toBe(90);
  });

  it("defines commands for opening settings with keybinding, category, and executable handler", async () => {
    const commands = settingsPluginDescriptor.contributions?.commands;
    expect(commands).toBeDefined();
    expect(Array.isArray(commands)).toBe(true);
    expect(commands?.length).toBeGreaterThan(0);

    const openCmd = commands?.find((c) => c.id === "settings.open");
    expect(openCmd).toBeDefined();
    expect(openCmd?.title).toBe("Open Settings");
    expect(openCmd?.keybinding).toBe("Mod+,");
    expect(openCmd?.category).toBe("Preferences");
    expect(typeof openCmd?.handler).toBe("function");

    const result = await openCmd?.handler?.();
    expect(result).toEqual({ action: "open_settings", route: "/dashboard/settings" });
  });

  it("defines navigation item for settings with aligned dashboard route and icon", () => {
    const nav = settingsPluginDescriptor.contributions?.navigation;
    expect(nav).toBeDefined();
    expect(Array.isArray(nav)).toBe(true);
    expect(nav?.length).toBeGreaterThan(0);

    const navItem = nav?.find((n) => n.id === "nav.settings" || n.label === "Settings");
    expect(navItem).toBeDefined();
    expect(navItem?.id).toBe("nav.settings");
    expect(navItem?.label).toBe("Settings");
    expect(navItem?.path).toBe("/dashboard/settings");
    expect(navItem?.icon).toBe("Settings");
    expect(navItem?.order).toBe(90);
  });

  it("re-exports SettingsView component correctly", () => {
    expect(ReExportedSettingsView).toBe(SettingsView);
  });

  it("registers cleanly with PluginRegistry and queries contributions", async () => {
    const registry = new PluginRegistry();
    registry.register(settingsPluginDescriptor);

    expect(registry.hasPlugin("settings")).toBe(true);
    expect(registry.getPlugin("settings")).toBe(settingsPluginDescriptor);

    // Verify service requirements check passes since settings has no missing dependencies
    const serviceCheck = registry.checkPluginServices("settings", []);
    expect(serviceCheck.valid).toBe(true);
    expect(serviceCheck.missing).toEqual([]);

    // Query screens
    const screens = registry.getScreens();
    const settingsScreen = screens.find((s) => s.id === "settings.view");
    expect(settingsScreen).toBeDefined();
    expect(settingsScreen?.component).toBe(SettingsView);

    // Query commands
    const commands = registry.getCommands();
    const openCmd = commands.find((c) => c.id === "settings.open");
    expect(openCmd).toBeDefined();
    expect(await openCmd?.handler?.()).toEqual({
      action: "open_settings",
      route: "/dashboard/settings",
    });

    // Query navigation
    const navItems = registry.getNavigation();
    const navItem = navItems.find((n) => n.id === "nav.settings");
    expect(navItem).toBeDefined();
    expect(navItem?.order).toBe(90);
  });
});
