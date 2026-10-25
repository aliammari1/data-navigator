import { describe, expect, it, vi } from "vitest";
import {
  createPluginRegistry,
  type FeaturePluginDescriptor,
  PluginRegistry,
} from "../src/index.js";

describe("PluginRegistry", () => {
  it("creates a new registry instance via constructor and factory", () => {
    const reg1 = new PluginRegistry();
    const reg2 = createPluginRegistry();

    expect(reg1).toBeInstanceOf(PluginRegistry);
    expect(reg2).toBeInstanceOf(PluginRegistry);
    expect(reg1.size).toBe(0);
    expect(reg2.size).toBe(0);
  });

  describe("Registration & Retrieval", () => {
    it("registers a plugin and retrieves it by id", () => {
      const registry = new PluginRegistry();
      const plugin: FeaturePluginDescriptor = {
        id: "test-plugin",
        name: "Test Plugin",
        version: "1.0.0",
        description: "A test plugin",
      };

      registry.register(plugin);

      expect(registry.size).toBe(1);
      expect(registry.hasPlugin("test-plugin")).toBe(true);
      expect(registry.getPlugin("test-plugin")).toBe(plugin);
      expect(registry.getAllPlugins()).toEqual([plugin]);
    });

    it("unregisters an existing plugin", () => {
      const registry = new PluginRegistry();
      const plugin: FeaturePluginDescriptor = {
        id: "test-plugin",
        name: "Test Plugin",
        version: "1.0.0",
      };

      registry.register(plugin);
      expect(registry.hasPlugin("test-plugin")).toBe(true);

      const removed = registry.unregister("test-plugin");
      expect(removed).toBe(true);
      expect(registry.hasPlugin("test-plugin")).toBe(false);
      expect(registry.size).toBe(0);

      const removedAgain = registry.unregister("test-plugin");
      expect(removedAgain).toBe(false);
    });

    it("clears all registered plugins", () => {
      const registry = new PluginRegistry();
      registry.register({ id: "p1", name: "P1", version: "1.0.0" });
      registry.register({ id: "p2", name: "P2", version: "1.0.0" });

      expect(registry.size).toBe(2);
      registry.clear();
      expect(registry.size).toBe(0);
      expect(registry.getAllPlugins()).toEqual([]);
    });
  });

  describe("Validation & Duplicate ID Errors", () => {
    it("throws an error when registering a duplicate plugin ID", () => {
      const registry = new PluginRegistry();
      const plugin1: FeaturePluginDescriptor = {
        id: "duplicate-id",
        name: "Plugin 1",
        version: "1.0.0",
      };
      const plugin2: FeaturePluginDescriptor = {
        id: "duplicate-id",
        name: "Plugin 2",
        version: "2.0.0",
      };

      registry.register(plugin1);

      expect(() => registry.register(plugin2)).toThrow(
        'Plugin with id "duplicate-id" is already registered',
      );
    });

    it("validates descriptor structure and required fields", () => {
      const registry = new PluginRegistry();

      expect(() => registry.register(null as any)).toThrow(TypeError);
      expect(() => registry.register({} as any)).toThrow(
        "Plugin descriptor must have a valid non-empty string id",
      );
      expect(() => registry.register({ id: "" } as any)).toThrow(
        "Plugin descriptor must have a valid non-empty string id",
      );
      expect(() => registry.register({ id: "valid-id" } as any)).toThrow(
        'Plugin "valid-id" must have a valid non-empty string name',
      );
      expect(() => registry.register({ id: "valid-id", name: "Name" } as any)).toThrow(
        'Plugin "valid-id" must have a valid non-empty string version',
      );
    });
  });

  describe("Querying Contributions", () => {
    it("queries contributions by type across registered plugins", () => {
      const registry = new PluginRegistry();

      registry.register({
        id: "collab",
        name: "Collaboration",
        version: "1.0.0",
        contributions: {
          screens: [{ id: "collab-room", title: "Collaboration Room", route: "/collab" }],
          commands: [{ id: "collab.share", title: "Share Session", category: "Collaboration" }],
          settings: [{ id: "collab.serverUrl", title: "Server URL", section: "Collaboration" }],
          navigation: [{ id: "nav-collab", label: "Collab", path: "/collab", icon: "users" }],
        },
      });

      registry.register({
        id: "analytics",
        name: "Analytics",
        version: "1.0.0",
        contributions: {
          screens: [{ id: "analytics-dash", title: "Dashboard", route: "/analytics" }],
          commands: [{ id: "analytics.export", title: "Export Metrics", category: "Analytics" }],
        },
      });

      // Generic query
      const screens = registry.getContributions("screens");
      expect(screens).toHaveLength(2);
      expect(screens.map((s) => s.id)).toEqual(["collab-room", "analytics-dash"]);

      const commands = registry.getContributions("commands");
      expect(commands).toHaveLength(2);
      expect(commands.map((c) => c.id)).toEqual(["collab.share", "analytics.export"]);

      // Dedicated getters
      expect(registry.getScreens()).toEqual(screens);
      expect(registry.getCommands()).toEqual(commands);

      const settings = registry.getSettings();
      expect(settings).toHaveLength(1);
      expect(settings[0].id).toBe("collab.serverUrl");

      const nav = registry.getNavigation();
      expect(nav).toHaveLength(1);
      expect(nav[0].id).toBe("nav-collab");
    });

    it("handles plugins with undefined or empty contributions gracefully", () => {
      const registry = new PluginRegistry();
      registry.register({
        id: "bare-plugin",
        name: "Bare Plugin",
        version: "1.0.0",
      });

      expect(registry.getScreens()).toEqual([]);
      expect(registry.getCommands()).toEqual([]);
      expect(registry.getSettings()).toEqual([]);
      expect(registry.getNavigation()).toEqual([]);
      expect(registry.getContributions("custom" as any)).toEqual([]);
    });
  });

  describe("Checking Required Services", () => {
    it("checks required services for a specific plugin with string array", () => {
      const registry = new PluginRegistry();
      registry.register({
        id: "data-sync",
        name: "Data Sync",
        version: "1.0.0",
        requiredServices: ["database", "auth", "network"],
      });

      // Partial services
      const result1 = registry.checkRequiredServices("data-sync", ["database"]);
      expect(result1.valid).toBe(false);
      expect(result1.missing).toEqual(["auth", "network"]);

      // All services available
      const result2 = registry.checkRequiredServices("data-sync", [
        "database",
        "auth",
        "network",
        "extra",
      ]);
      expect(result2.valid).toBe(true);
      expect(result2.missing).toEqual([]);
    });

    it("checks required services using Set or Object dictionary", () => {
      const registry = new PluginRegistry();
      const plugin: FeaturePluginDescriptor = {
        id: "reporter",
        name: "Reporter",
        version: "1.0.0",
        requiredServices: ["storage", "logger"],
      };
      registry.register(plugin);

      // Using Set
      const setCheck = registry.checkPluginServices(plugin, new Set(["storage", "logger"]));
      expect(setCheck.valid).toBe(true);
      expect(setCheck.missing).toEqual([]);

      // Using Object/Record
      const objCheck = registry.checkPluginServices("reporter", {
        storage: {},
        otherService: {},
      });
      expect(objCheck.valid).toBe(false);
      expect(objCheck.missing).toEqual(["logger"]);
    });

    it("checks required services across all registered plugins", () => {
      const registry = new PluginRegistry();
      registry.register({
        id: "p1",
        name: "P1",
        version: "1.0.0",
        requiredServices: ["db"],
      });
      registry.register({
        id: "p2",
        name: "P2",
        version: "1.0.0",
        requiredServices: ["cache", "db"],
      });
      registry.register({
        id: "p3",
        name: "P3",
        version: "1.0.0",
        // No required services
      });

      const check1 = registry.checkRequiredServices(["db"]);
      expect(check1.valid).toBe(false);
      expect(check1.missingByPlugin).toEqual({
        p2: ["cache"],
      });

      const check2 = registry.checkRequiredServices(["db", "cache"]);
      expect(check2.valid).toBe(true);
      expect(check2.missingByPlugin).toEqual({});
    });

    it("throws when checking services for a non-registered plugin id", () => {
      const registry = new PluginRegistry();
      expect(() => registry.checkPluginServices("unknown", [])).toThrow(
        "Plugin not found: unknown",
      );
    });
  });

  describe("Lifecycle Hooks Activation & Deactivation", () => {
    it("invokes activate and deactivate hooks on plugin descriptor", async () => {
      const registry = new PluginRegistry();
      const activateFn = vi.fn();
      const deactivateFn = vi.fn();

      const plugin: FeaturePluginDescriptor = {
        id: "lifecycle-plugin",
        name: "Lifecycle Plugin",
        version: "1.0.0",
        activate: activateFn,
        deactivate: deactivateFn,
      };

      registry.register(plugin);

      const context = { appVersion: "1.0.0" };
      const services = { db: {} };

      await registry.activatePlugin("lifecycle-plugin", context, services);
      expect(activateFn).toHaveBeenCalledWith(context, services);

      await registry.deactivatePlugin("lifecycle-plugin", context);
      expect(deactivateFn).toHaveBeenCalledWith(context);
    });

    it("invokes activate and deactivate hooks on plugin contributions if not on root", async () => {
      const registry = new PluginRegistry();
      const activateFn = vi.fn();
      const deactivateFn = vi.fn();

      const plugin: FeaturePluginDescriptor = {
        id: "contrib-lifecycle",
        name: "Contrib Lifecycle",
        version: "1.0.0",
        contributions: {
          activate: activateFn,
          deactivate: deactivateFn,
        },
      };

      registry.register(plugin);

      await registry.activatePlugin(plugin, { id: 1 }, { svc: 2 });
      expect(activateFn).toHaveBeenCalledWith({ id: 1 }, { svc: 2 });

      await registry.deactivatePlugin(plugin, { id: 1 });
      expect(deactivateFn).toHaveBeenCalledWith({ id: 1 });
    });
  });
});
