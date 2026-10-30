import { PluginRegistry } from "@dn/plugin-sdk";
import { describe, expect, it } from "vitest";
import { DataImportWizard, importPluginDescriptor } from "../src/plugin/index.js";

describe("importPluginDescriptor", () => {
  it("has valid metadata and description", () => {
    expect(importPluginDescriptor.id).toBe("data-import");
    expect(importPluginDescriptor.name).toBe("Data Import");
    expect(importPluginDescriptor.version).toBe("1.0.0");
    expect(importPluginDescriptor.description).toBe(
      "Dataset ingestion, CSV/delimited sniffing, and import wizard",
    );
  });

  it("defines screen contribution for data import wizard with aligned route", () => {
    const screens = importPluginDescriptor.contributions?.screens;
    expect(screens).toBeDefined();
    expect(Array.isArray(screens)).toBe(true);
    expect(screens?.length).toBeGreaterThan(0);

    const wizardScreen = screens?.find((s) => s.id === "import.wizard");
    expect(wizardScreen).toBeDefined();
    expect(wizardScreen?.title).toBe("Data Import Wizard");
    expect(wizardScreen?.route).toBe("/dashboard/import");
    expect(wizardScreen?.icon).toBe("Upload");
    expect(wizardScreen?.component).toBe(DataImportWizard);
  });

  it("defines command for open-file with keybinding and executable handler", async () => {
    const commands = importPluginDescriptor.contributions?.commands;
    expect(commands).toBeDefined();
    const commandIds = commands?.map((c) => c.id);
    expect(commandIds).toContain("import.open-file");

    const openFileCmd = commands?.find((c) => c.id === "import.open-file");
    expect(openFileCmd).toBeDefined();
    expect(openFileCmd?.title).toBe("Import File");
    expect(openFileCmd?.category).toBe("Import");
    expect(openFileCmd?.keybinding).toBe("Mod+O");
    expect(typeof openFileCmd?.handler).toBe("function");

    const result = await openFileCmd?.handler?.();
    expect(result).toEqual({ action: "open_file" });
  });

  it("defines navigation item for import with aligned route and icon", () => {
    const nav = importPluginDescriptor.contributions?.navigation;
    expect(nav).toBeDefined();
    expect(nav?.length).toBeGreaterThan(0);

    const navItem = nav?.find((n) => n.id === "nav.import");
    expect(navItem).toBeDefined();
    expect(navItem?.label).toBe("Import");
    expect(navItem?.path).toBe("/dashboard/import");
    expect(navItem?.icon).toBe("Upload");
    expect(navItem?.order).toBe(30);
  });

  it("registers cleanly with PluginRegistry and exposes all contributions", () => {
    const registry = new PluginRegistry();
    registry.register(importPluginDescriptor);

    expect(registry.hasPlugin("data-import")).toBe(true);
    expect(registry.getPlugin("data-import")).toBe(importPluginDescriptor);

    // Verify screens registered
    const registeredScreens = registry.getScreens();
    const registeredWizard = registeredScreens.find((s) => s.id === "import.wizard");
    expect(registeredWizard).toBeDefined();
    expect(registeredWizard?.route).toBe("/dashboard/import");
    expect(registeredWizard?.component).toBe(DataImportWizard);

    // Verify commands registered and executable
    const registeredCommands = registry.getCommands();
    const registeredCmd = registeredCommands.find((c) => c.id === "import.open-file");
    expect(registeredCmd).toBeDefined();
    expect(registeredCmd?.handler?.()).toEqual({ action: "open_file" });

    // Verify navigation registered
    const registeredNav = registry.getNavigation();
    const registeredNavItem = registeredNav.find((n) => n.id === "nav.import");
    expect(registeredNavItem).toBeDefined();
    expect(registeredNavItem?.path).toBe("/dashboard/import");
    expect(registeredNavItem?.order).toBe(30);

    // Service check should pass since no required services are mandated
    const checkResult = registry.checkPluginServices("data-import", []);
    expect(checkResult.valid).toBe(true);
    expect(checkResult.missing).toEqual([]);
  });
});
