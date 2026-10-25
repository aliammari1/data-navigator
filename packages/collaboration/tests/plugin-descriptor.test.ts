import { PluginRegistry } from "@dn/plugin-sdk";
import { describe, expect, it } from "vitest";
import { collaborationPluginDescriptor } from "../src/plugin/index.js";

describe("collaborationPluginDescriptor", () => {
  it("has valid metadata and required services", () => {
    expect(collaborationPluginDescriptor.id).toBe("collaboration");
    expect(collaborationPluginDescriptor.name).toBe("Real-time Collaboration");
    expect(collaborationPluginDescriptor.version).toBe("1.0.0");
    expect(collaborationPluginDescriptor.requiredServices).toEqual(["collaborationService"]);
  });

  it("defines screen contribution for collaborative workspace with aligned dashboard route", () => {
    const screens = collaborationPluginDescriptor.contributions?.screens;
    expect(screens).toBeDefined();
    expect(Array.isArray(screens)).toBe(true);
    expect(screens?.length).toBeGreaterThan(0);

    const workspaceScreen = screens?.find((s) => s.id === "collaboration.workspace");
    expect(workspaceScreen).toBeDefined();
    expect(workspaceScreen?.title).toBe("Collaborative Workspace");
    expect(workspaceScreen?.route).toBe("/dashboard/collaborative");
    expect(workspaceScreen?.component).toBeDefined();
  });

  it("defines commands for invitation and panel toggling with executable handlers", async () => {
    const commands = collaborationPluginDescriptor.contributions?.commands;
    expect(commands).toBeDefined();
    const commandIds = commands?.map((c) => c.id);
    expect(commandIds).toContain("collab.invite");
    expect(commandIds).toContain("collab.toggle-panel");

    const inviteCmd = commands?.find((c) => c.id === "collab.invite");
    expect(inviteCmd).toBeDefined();
    expect(typeof inviteCmd?.handler).toBe("function");
    const inviteResult = await inviteCmd?.handler?.();
    expect(inviteResult).toEqual({ action: "open_invite_dialog" });

    const toggleCmd = commands?.find((c) => c.id === "collab.toggle-panel");
    expect(toggleCmd).toBeDefined();
    expect(typeof toggleCmd?.handler).toBe("function");
    const toggleResult = await toggleCmd?.handler?.();
    expect(toggleResult).toEqual({ action: "toggle_panel" });
  });

  it("defines navigation item for collaboration with aligned dashboard route", () => {
    const nav = collaborationPluginDescriptor.contributions?.navigation;
    expect(nav).toBeDefined();
    expect(nav?.length).toBeGreaterThan(0);
    const navItem = nav?.find((n) => n.id === "nav.collaboration" || n.label === "Collaboration");
    expect(navItem).toBeDefined();
    expect(navItem?.path).toBe("/dashboard/collaborative");
  });

  it("registers cleanly with PluginRegistry and enforces service dependencies", () => {
    const registry = new PluginRegistry();
    registry.register(collaborationPluginDescriptor);

    expect(registry.hasPlugin("collaboration")).toBe(true);
    expect(registry.getPlugin("collaboration")).toBe(collaborationPluginDescriptor);

    // Missing service check
    const checkMissing = registry.checkPluginServices("collaboration", []);
    expect(checkMissing.valid).toBe(false);
    expect(checkMissing.missing).toEqual(["collaborationService"]);

    // Provided service check
    const checkProvided = registry.checkPluginServices("collaboration", ["collaborationService"]);
    expect(checkProvided.valid).toBe(true);
    expect(checkProvided.missing).toEqual([]);

    // Commands retrievable from registry have executable handlers
    const registeredCommands = registry.getCommands();
    const registeredInvite = registeredCommands.find((c) => c.id === "collab.invite");
    expect(registeredInvite?.handler?.()).toEqual({ action: "open_invite_dialog" });
    const registeredToggle = registeredCommands.find((c) => c.id === "collab.toggle-panel");
    expect(registeredToggle?.handler?.()).toEqual({ action: "toggle_panel" });
  });
});
