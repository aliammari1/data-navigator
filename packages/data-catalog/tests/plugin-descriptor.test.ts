import { PluginRegistry } from "@dn/plugin-sdk";
import { describe, expect, it } from "vitest";
import { CatalogExplorerView, catalogPluginDescriptor } from "../src/plugin/index.js";

describe("catalogPluginDescriptor", () => {
  it("has valid metadata and description", () => {
    expect(catalogPluginDescriptor.id).toBe("catalog");
    expect(catalogPluginDescriptor.name).toBe("Data Catalog");
    expect(catalogPluginDescriptor.version).toBe("1.0.0");
    expect(catalogPluginDescriptor.description).toBe(
      "Dataset catalog, folders hierarchy, and metadata explorer",
    );
  });

  it("defines screen contribution for catalog explorer with aligned dashboard route", () => {
    const screens = catalogPluginDescriptor.contributions?.screens;
    expect(screens).toBeDefined();
    expect(Array.isArray(screens)).toBe(true);
    expect(screens?.length).toBeGreaterThan(0);

    const explorerScreen = screens?.find((s) => s.id === "catalog.explorer");
    expect(explorerScreen).toBeDefined();
    expect(explorerScreen?.title).toBe("Data Catalog");
    expect(explorerScreen?.route).toBe("/dashboard/catalog");
    expect(explorerScreen?.icon).toBe("Database");
    expect(explorerScreen?.component).toBe(CatalogExplorerView);
  });

  it("defines commands for new folder creation with keybinding and executable handler", async () => {
    const commands = catalogPluginDescriptor.contributions?.commands;
    expect(commands).toBeDefined();
    const commandIds = commands?.map((c) => c.id);
    expect(commandIds).toContain("catalog.new-folder");

    const newFolderCmd = commands?.find((c) => c.id === "catalog.new-folder");
    expect(newFolderCmd).toBeDefined();
    expect(newFolderCmd?.title).toBe("New Catalog Folder");
    expect(newFolderCmd?.category).toBe("Catalog");
    expect(newFolderCmd?.keybinding).toBe("Mod+Shift+N");
    expect(typeof newFolderCmd?.handler).toBe("function");

    const result = await newFolderCmd?.handler?.();
    expect(result).toEqual({ action: "create_folder" });
  });

  it("defines navigation item for catalog with aligned dashboard route and icon", () => {
    const nav = catalogPluginDescriptor.contributions?.navigation;
    expect(nav).toBeDefined();
    expect(nav?.length).toBeGreaterThan(0);

    const navItem = nav?.find((n) => n.id === "nav.catalog");
    expect(navItem).toBeDefined();
    expect(navItem?.label).toBe("Catalog");
    expect(navItem?.path).toBe("/dashboard/catalog");
    expect(navItem?.icon).toBe("Database");
    expect(navItem?.order).toBe(20);
  });

  it("registers cleanly with PluginRegistry and exposes all contributions", () => {
    const registry = new PluginRegistry();
    registry.register(catalogPluginDescriptor);

    expect(registry.hasPlugin("catalog")).toBe(true);
    expect(registry.getPlugin("catalog")).toBe(catalogPluginDescriptor);

    // Verify screens registered
    const registeredScreens = registry.getScreens();
    const registeredExplorer = registeredScreens.find((s) => s.id === "catalog.explorer");
    expect(registeredExplorer).toBeDefined();
    expect(registeredExplorer?.route).toBe("/dashboard/catalog");
    expect(registeredExplorer?.component).toBe(CatalogExplorerView);

    // Verify commands registered and executable
    const registeredCommands = registry.getCommands();
    const registeredNewFolder = registeredCommands.find((c) => c.id === "catalog.new-folder");
    expect(registeredNewFolder).toBeDefined();
    expect(registeredNewFolder?.handler?.()).toEqual({ action: "create_folder" });

    // Verify navigation registered
    const registeredNav = registry.getNavigation();
    const registeredNavItem = registeredNav.find((n) => n.id === "nav.catalog");
    expect(registeredNavItem).toBeDefined();
    expect(registeredNavItem?.path).toBe("/dashboard/catalog");
    expect(registeredNavItem?.order).toBe(20);

    // Service check should pass since no required services are mandated
    const checkResult = registry.checkPluginServices("catalog", []);
    expect(checkResult.valid).toBe(true);
    expect(checkResult.missing).toEqual([]);
  });
});
