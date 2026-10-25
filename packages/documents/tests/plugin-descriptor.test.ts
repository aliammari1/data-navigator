import { PluginRegistry } from "@dn/plugin-sdk";
import { describe, expect, it } from "vitest";
import { documentsPluginDescriptor, OfficeTemplateCard } from "../src/plugin/index.js";

describe("documentsPluginDescriptor", () => {
  it("has valid metadata and description", () => {
    expect(documentsPluginDescriptor.id).toBe("documents");
    expect(documentsPluginDescriptor.name).toBe("Documents & Templates");
    expect(documentsPluginDescriptor.version).toBe("1.0.0");
    expect(documentsPluginDescriptor.description).toBe(
      "Office document templates, binary generators, and export contracts",
    );
  });

  it("defines screen contribution for document templates with aligned route", () => {
    const screens = documentsPluginDescriptor.contributions?.screens;
    expect(screens).toBeDefined();
    expect(Array.isArray(screens)).toBe(true);
    expect(screens?.length).toBeGreaterThan(0);

    const templatesScreen = screens?.find((s) => s.id === "documents.templates");
    expect(templatesScreen).toBeDefined();
    expect(templatesScreen?.title).toBe("Document Templates");
    expect(templatesScreen?.route).toBe("/dashboard/documents");
    expect(templatesScreen?.icon).toBe("FileText");
    expect(templatesScreen?.component).toBe(OfficeTemplateCard);
  });

  it("defines command for new document with keybinding and executable handler", async () => {
    const commands = documentsPluginDescriptor.contributions?.commands;
    expect(commands).toBeDefined();
    const commandIds = commands?.map((c) => c.id);
    expect(commandIds).toContain("documents.new");

    const newDocCmd = commands?.find((c) => c.id === "documents.new");
    expect(newDocCmd).toBeDefined();
    expect(newDocCmd?.title).toBe("New Document");
    expect(newDocCmd?.category).toBe("Documents");
    expect(newDocCmd?.keybinding).toBe("Mod+Shift+D");
    expect(typeof newDocCmd?.handler).toBe("function");

    const result = await newDocCmd?.handler?.();
    expect(result).toEqual({ action: "new_document" });
  });

  it("defines navigation item for documents with aligned route and icon", () => {
    const nav = documentsPluginDescriptor.contributions?.navigation;
    expect(nav).toBeDefined();
    expect(nav?.length).toBeGreaterThan(0);

    const navItem = nav?.find((n) => n.id === "nav.documents");
    expect(navItem).toBeDefined();
    expect(navItem?.label).toBe("Documents");
    expect(navItem?.path).toBe("/dashboard/documents");
    expect(navItem?.icon).toBe("FileText");
    expect(navItem?.order).toBe(60);
  });

  it("registers cleanly with PluginRegistry and exposes all contributions", () => {
    const registry = new PluginRegistry();
    registry.register(documentsPluginDescriptor);

    expect(registry.hasPlugin("documents")).toBe(true);
    expect(registry.getPlugin("documents")).toBe(documentsPluginDescriptor);

    // Verify screens registered
    const registeredScreens = registry.getScreens();
    const registeredTemplates = registeredScreens.find((s) => s.id === "documents.templates");
    expect(registeredTemplates).toBeDefined();
    expect(registeredTemplates?.route).toBe("/dashboard/documents");
    expect(registeredTemplates?.component).toBe(OfficeTemplateCard);

    // Verify commands registered and executable
    const registeredCommands = registry.getCommands();
    const registeredCmd = registeredCommands.find((c) => c.id === "documents.new");
    expect(registeredCmd).toBeDefined();
    expect(registeredCmd?.handler?.()).toEqual({ action: "new_document" });

    // Verify navigation registered
    const registeredNav = registry.getNavigation();
    const registeredNavItem = registeredNav.find((n) => n.id === "nav.documents");
    expect(registeredNavItem).toBeDefined();
    expect(registeredNavItem?.path).toBe("/dashboard/documents");
    expect(registeredNavItem?.order).toBe(60);

    // Service check should pass since no required services are mandated
    const checkResult = registry.checkPluginServices("documents", []);
    expect(checkResult.valid).toBe(true);
    expect(checkResult.missing).toEqual([]);
  });
});
