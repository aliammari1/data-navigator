import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";
import { catalogPluginDescriptor } from "@dn/data-catalog/plugin";
import { importPluginDescriptor } from "@dn/data-import/plugin";
import { settingsPluginDescriptor } from "@dn/settings/plugin";
import { describe, expect, it, vi } from "vitest";
import {
  composeFeatures,
  createFeatureComposition,
  FeatureCompositionSeam,
  MissingServiceDependencyError,
} from "../../src/composition/index.js";

describe("Host Feature Composition Seam", () => {
  const mockCollaborationService = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    createWorkspace: vi.fn(),
  };

  describe("Composition with collaboration plugin", () => {
    it("composing succeeds when required services are provided", () => {
      const seam = createFeatureComposition();
      seam.registerPlugin(collaborationPluginDescriptor);
      seam.bindService("collaborationService", mockCollaborationService);

      const composed = seam.compose();

      // Plugins verification
      expect(composed.plugins).toHaveLength(1);
      expect(composed.plugins[0].id).toBe("collaboration");
      expect(composed.plugins[0].name).toBe("Real-time Collaboration");

      // Bound services verification
      expect(composed.services.collaborationService).toBe(mockCollaborationService);

      // Navigation derivation verification
      expect(composed.navigation.length).toBeGreaterThan(0);
      const collabNav = composed.navigation.find(
        (n) => n.id === "nav.collaboration" || n.label === "Collaboration",
      );
      expect(collabNav).toBeDefined();
      expect(collabNav?.path).toBe("/dashboard/collaborative");
      expect(collabNav?.href).toBe("/dashboard/collaborative");
      expect(collabNav?.title).toBe("Collaboration");
      expect(collabNav?.pluginId).toBe("collaboration");

      // Command derivation verification
      expect(composed.commands.length).toBeGreaterThanOrEqual(2);
      const inviteCmd = composed.getCommand("collab.invite");
      expect(inviteCmd).toBeDefined();
      expect(inviteCmd?.title).toBe("Invite Collaborator");
      expect(inviteCmd?.category).toBe("Collaboration");
      expect(inviteCmd?.pluginId).toBe("collaboration");

      const toggleCmd = composed.getCommand("collab.toggle-panel");
      expect(toggleCmd).toBeDefined();
      expect(toggleCmd?.title).toBe("Toggle Collaboration Panel");
      expect(toggleCmd?.pluginId).toBe("collaboration");

      // Screen derivation verification
      const screen = composed.getScreen("collaboration.workspace");
      expect(screen).toBeDefined();
      expect(screen?.title).toBe("Collaborative Workspace");
      expect(screen?.route).toBe("/dashboard/collaborative");
      expect(screen?.component).toBeDefined();
      expect(screen?.pluginId).toBe("collaboration");
    });

    it("composing throws an actionable error when required service is omitted", () => {
      const seam = createFeatureComposition();
      seam.registerPlugin(collaborationPluginDescriptor);
      // collaborationService is intentionally NOT bound

      expect(() => seam.compose()).toThrowError(MissingServiceDependencyError);

      try {
        seam.compose();
        expect.unreachable("should have thrown MissingServiceDependencyError");
      } catch (err) {
        expect(err).toBeInstanceOf(MissingServiceDependencyError);
        const missingErr = err as MissingServiceDependencyError;
        expect(missingErr.pluginId).toBe("collaboration");
        expect(missingErr.missingServices).toEqual(["collaborationService"]);
        expect(missingErr.message).toContain('Cannot compose plugin "collaboration"');
        expect(missingErr.message).toContain("collaborationService");
      }
    });

    it("validateDependencies returns actionable status before composing", () => {
      const seam = new FeatureCompositionSeam();
      seam.registerPlugin(collaborationPluginDescriptor);

      // Before binding services: invalid
      const unvalidated = seam.validateDependencies();
      expect(unvalidated.valid).toBe(false);
      expect(unvalidated.missingByPlugin.collaboration).toEqual(["collaborationService"]);

      // After binding services: valid
      seam.bindServices({ collaborationService: mockCollaborationService });
      const validated = seam.validateDependencies();
      expect(validated.valid).toBe(true);
      expect(validated.missingByPlugin).toEqual({});
    });
  });

  describe("composeFeatures functional helper", () => {
    it("composes features directly with provided services", () => {
      const composed = composeFeatures([collaborationPluginDescriptor], {
        collaborationService: mockCollaborationService,
      });

      expect(composed.plugins).toHaveLength(1);
      expect(composed.plugins[0].id).toBe("collaboration");
      expect(composed.navigation.length).toBeGreaterThan(0);
      expect(composed.commands.length).toBeGreaterThan(0);
    });

    it("throws MissingServiceDependencyError when services are omitted in functional helper", () => {
      expect(() => composeFeatures([collaborationPluginDescriptor], {})).toThrowError(
        MissingServiceDependencyError,
      );
    });
  });

  describe("Lifecycle and command execution", () => {
    it("executes registered command handlers", async () => {
      const handlerFn = vi.fn().mockResolvedValue("executed");
      const customPlugin = {
        id: "custom-tools",
        name: "Custom Tools",
        version: "1.0.0",
        contributions: {
          commands: [
            {
              id: "tools.test",
              title: "Test Tool",
              handler: handlerFn,
            },
          ],
        },
      };

      const composed = composeFeatures([customPlugin], {});
      const result = await composed.executeCommand("tools.test", "arg1");

      expect(handlerFn).toHaveBeenCalledWith("arg1");
      expect(result).toBe("executed");
    });

    it("throws when executing non-existent command", async () => {
      const composed = composeFeatures([], {});
      await expect(composed.executeCommand("nonexistent")).rejects.toThrow(
        'Command "nonexistent" not found',
      );
    });

    it("propagates activation and deactivation hooks", async () => {
      const activateFn = vi.fn();
      const deactivateFn = vi.fn();

      const hookPlugin = {
        id: "hooked-plugin",
        name: "Hooked",
        version: "1.0.0",
        activate: activateFn,
        deactivate: deactivateFn,
      };

      const services = { someService: 123 };
      const composed = composeFeatures([hookPlugin], services);

      await composed.activateAll({ user: "admin" });
      expect(activateFn).toHaveBeenCalledWith({ user: "admin" }, services);

      await composed.deactivateAll({ user: "admin" });
      expect(deactivateFn).toHaveBeenCalledWith({ user: "admin" });
    });
  });

  describe("Contribution deduplication (Finding G8)", () => {
    it("deduplicates screens across both internal map and public array keeping last registered", () => {
      const plugin1 = {
        id: "p1",
        name: "Plugin 1",
        version: "1.0.0",
        contributions: {
          screens: [
            { id: "screen.main", title: "Original Screen", route: "/main1" },
            { id: "screen.unique1", title: "Unique Screen 1", route: "/unique1" },
          ],
        },
      };

      const plugin2 = {
        id: "p2",
        name: "Plugin 2",
        version: "1.0.0",
        contributions: {
          screens: [
            { id: "screen.main", title: "Overridden Screen", route: "/main2" },
            { id: "screen.unique2", title: "Unique Screen 2", route: "/unique2" },
          ],
        },
      };

      const composed = composeFeatures([plugin1, plugin2], {});

      expect(composed.screens).toHaveLength(3);
      const duplicateMatches = composed.screens.filter((s) => s.id === "screen.main");
      expect(duplicateMatches).toHaveLength(1);
      expect(duplicateMatches[0].title).toBe("Overridden Screen");
      expect(duplicateMatches[0].pluginId).toBe("p2");

      const screenFromMap = composed.getScreen("screen.main");
      expect(screenFromMap).toBeDefined();
      expect(screenFromMap?.title).toBe("Overridden Screen");
      expect(screenFromMap).toBe(duplicateMatches[0]);
    });

    it("deduplicates commands across both internal map and public array keeping last registered", async () => {
      const handler1 = vi.fn().mockResolvedValue("from-p1");
      const handler2 = vi.fn().mockResolvedValue("from-p2");

      const plugin1 = {
        id: "p1",
        name: "Plugin 1",
        version: "1.0.0",
        contributions: {
          commands: [{ id: "cmd.action", title: "Original Action", handler: handler1 }],
        },
      };

      const plugin2 = {
        id: "p2",
        name: "Plugin 2",
        version: "1.0.0",
        contributions: {
          commands: [{ id: "cmd.action", title: "Overridden Action", handler: handler2 }],
        },
      };

      const composed = composeFeatures([plugin1, plugin2], {});

      expect(composed.commands).toHaveLength(1);
      expect(composed.commands[0].title).toBe("Overridden Action");
      expect(composed.commands[0].pluginId).toBe("p2");

      const cmdFromMap = composed.getCommand("cmd.action");
      expect(cmdFromMap).toBe(composed.commands[0]);

      const result = await composed.executeCommand("cmd.action");
      expect(result).toBe("from-p2");
      expect(handler1).not.toHaveBeenCalled();
      expect(handler2).toHaveBeenCalled();
    });

    it("deduplicates navigation and settings contributions without orphan array duplicates", () => {
      const plugin1 = {
        id: "p1",
        name: "Plugin 1",
        version: "1.0.0",
        contributions: {
          navigation: [{ id: "nav.item", label: "Nav 1", path: "/path1", order: 10 }],
          settings: [{ id: "setting.item", title: "Setting 1", order: 20 }],
        },
      };

      const plugin2 = {
        id: "p2",
        name: "Plugin 2",
        version: "1.0.0",
        contributions: {
          navigation: [{ id: "nav.item", label: "Nav 2 Overridden", path: "/path2", order: 5 }],
          settings: [{ id: "setting.item", title: "Setting 2 Overridden", order: 15 }],
        },
      };

      const composed = composeFeatures([plugin1, plugin2], {});

      expect(composed.navigation).toHaveLength(1);
      expect(composed.navigation[0].title).toBe("Nav 2 Overridden");
      expect(composed.navigation[0].href).toBe("/path2");
      expect(composed.navigation[0].pluginId).toBe("p2");

      expect(composed.settings).toHaveLength(1);
      expect(composed.settings[0].title).toBe("Setting 2 Overridden");
      expect(composed.settings[0].pluginId).toBe("p2");
    });
  });

  describe("Activation rollback on failure (Finding G8)", () => {
    it("triggers reverse-order rollback of already activated plugins when plugin activation fails", async () => {
      const order: string[] = [];

      const p1 = {
        id: "p1",
        name: "Plugin 1",
        version: "1.0.0",
        activate: vi.fn(async () => {
          order.push("p1:activate");
        }),
        deactivate: vi.fn(async () => {
          order.push("p1:deactivate");
        }),
      };

      const p2 = {
        id: "p2",
        name: "Plugin 2",
        version: "1.0.0",
        activate: vi.fn(async () => {
          order.push("p2:activate");
        }),
        deactivate: vi.fn(async () => {
          order.push("p2:deactivate");
        }),
      };

      const p3 = {
        id: "p3",
        name: "Plugin 3",
        version: "1.0.0",
        activate: vi.fn(async () => {
          order.push("p3:activate-fail");
          throw new Error("Plugin 3 activation failed");
        }),
        deactivate: vi.fn(async () => {
          order.push("p3:deactivate");
        }),
      };

      const p4 = {
        id: "p4",
        name: "Plugin 4",
        version: "1.0.0",
        activate: vi.fn(async () => {
          order.push("p4:activate");
        }),
        deactivate: vi.fn(async () => {
          order.push("p4:deactivate");
        }),
      };

      const composed = composeFeatures([p1, p2, p3, p4], {});

      await expect(composed.activateAll({ runId: 42 })).rejects.toThrow(
        "Plugin 3 activation failed",
      );

      // Verify execution order: p1 and p2 activated in order, p3 failed,
      // then p2 rolled back before p1 (reverse order LIFO).
      expect(order).toEqual([
        "p1:activate",
        "p2:activate",
        "p3:activate-fail",
        "p2:deactivate",
        "p1:deactivate",
      ]);

      // p3 and p4 deactivate should never have been invoked
      expect(p3.deactivate).not.toHaveBeenCalled();
      expect(p4.activate).not.toHaveBeenCalled();
      expect(p4.deactivate).not.toHaveBeenCalled();

      // context should be forwarded to deactivation
      expect(p2.deactivate).toHaveBeenCalledWith({ runId: 42 });
      expect(p1.deactivate).toHaveBeenCalledWith({ runId: 42 });
    });

    it("continues rollback of remaining plugins even if one rollback handler throws", async () => {
      const p1Deactivate = vi.fn();
      const p2Deactivate = vi.fn(() => {
        throw new Error("P2 rollback exploded");
      });

      const p1 = {
        id: "p1",
        name: "Plugin 1",
        version: "1.0.0",
        activate: vi.fn(),
        deactivate: p1Deactivate,
      };

      const p2 = {
        id: "p2",
        name: "Plugin 2",
        version: "1.0.0",
        activate: vi.fn(),
        deactivate: p2Deactivate,
      };

      const p3 = {
        id: "p3",
        name: "Plugin 3",
        version: "1.0.0",
        activate: vi.fn(() => {
          throw new Error("P3 failed");
        }),
      };

      const composed = composeFeatures([p1, p2, p3], {});

      await expect(composed.activateAll()).rejects.toThrow("P3 failed");
      expect(p2Deactivate).toHaveBeenCalled();
      expect(p1Deactivate).toHaveBeenCalled();
    });
  });

  describe("Safe reverse-order teardown (Finding G8)", () => {
    it("executes deactivation in reverse order (LIFO)", async () => {
      const order: string[] = [];

      const p1 = {
        id: "p1",
        name: "Plugin 1",
        version: "1.0.0",
        deactivate: () => {
          order.push("p1:deactivate");
        },
      };

      const p2 = {
        id: "p2",
        name: "Plugin 2",
        version: "1.0.0",
        deactivate: () => {
          order.push("p2:deactivate");
        },
      };

      const p3 = {
        id: "p3",
        name: "Plugin 3",
        version: "1.0.0",
        deactivate: () => {
          order.push("p3:deactivate");
        },
      };

      const composed = composeFeatures([p1, p2, p3], {});
      await composed.deactivateAll();

      expect(order).toEqual(["p3:deactivate", "p2:deactivate", "p1:deactivate"]);
    });

    it("traps individual disposer errors so all remaining plugins are still deactivated", async () => {
      const p1Deactivate = vi.fn();
      const p2Deactivate = vi.fn(() => {
        throw new Error("P2 teardown failed");
      });
      const p3Deactivate = vi.fn();

      const p1 = { id: "p1", name: "P1", version: "1.0.0", deactivate: p1Deactivate };
      const p2 = { id: "p2", name: "P2", version: "1.0.0", deactivate: p2Deactivate };
      const p3 = { id: "p3", name: "P3", version: "1.0.0", deactivate: p3Deactivate };

      const composed = composeFeatures([p1, p2, p3], {});

      try {
        await composed.deactivateAll();
        expect.unreachable("should have thrown AggregateError");
      } catch (err) {
        expect(err).toBeInstanceOf(AggregateError);
        const aggErr = err as AggregateError;
        expect(aggErr.errors).toHaveLength(1);
        expect((aggErr.errors[0] as Error).message).toBe("P2 teardown failed");
      }

      // All three plugins were invoked in reverse order
      expect(p3Deactivate).toHaveBeenCalled();
      expect(p2Deactivate).toHaveBeenCalled();
      expect(p1Deactivate).toHaveBeenCalled();
    });

    it("collects multiple disposer errors into AggregateError", async () => {
      const p1 = {
        id: "p1",
        name: "P1",
        version: "1.0.0",
        deactivate: () => {
          throw new Error("Err 1");
        },
      };
      const p2 = {
        id: "p2",
        name: "P2",
        version: "1.0.0",
        deactivate: vi.fn(),
      };
      const p3 = {
        id: "p3",
        name: "P3",
        version: "1.0.0",
        deactivate: () => {
          throw new Error("Err 3");
        },
      };

      const composed = composeFeatures([p1, p2, p3], {});

      try {
        await composed.deactivateAll();
        expect.unreachable("should have thrown AggregateError");
      } catch (err) {
        expect(err).toBeInstanceOf(AggregateError);
        const aggErr = err as AggregateError;
        expect(aggErr.errors).toHaveLength(2);
        const messages = aggErr.errors.map((e) => (e as Error).message);
        expect(messages).toEqual(["Err 3", "Err 1"]);
      }

      expect(p2.deactivate).toHaveBeenCalled();
    });
  });

  describe("Multi-feature plugin composition across portable packages", () => {
    it("composes capability plugins and derives unified navigation, screens, and commands", () => {
      const seam = createFeatureComposition();
      seam.registerPlugins([
        collaborationPluginDescriptor,
        settingsPluginDescriptor,
        catalogPluginDescriptor,
        importPluginDescriptor,
      ]);
      seam.bindService("collaborationService", mockCollaborationService);

      const composed = seam.compose();

      // All 4 plugins are registered
      expect(composed.plugins).toHaveLength(4);
      const pluginIds = composed.plugins.map((p) => p.id);
      expect(pluginIds).toContain("collaboration");
      expect(pluginIds).toContain("settings");
      expect(pluginIds).toContain("catalog");
      expect(pluginIds).toContain("data-import");

      // Verify screens across plugins
      expect(composed.getScreen("collaboration.workspace")).toBeDefined();
      expect(composed.getScreen("settings.view")).toBeDefined();
      expect(composed.getScreen("catalog.explorer")).toBeDefined();
      expect(composed.getScreen("import.wizard")).toBeDefined();

      // Verify commands across plugins
      expect(composed.getCommand("collab.invite")).toBeDefined();
      expect(composed.getCommand("settings.open")).toBeDefined();
      expect(composed.getCommand("catalog.new-folder")).toBeDefined();
      expect(composed.getCommand("import.open-file")).toBeDefined();

      // Verify navigation across plugins
      const navIds = composed.navigation.map((n) => n.id);
      expect(navIds).toContain("nav.collaboration");
      expect(navIds).toContain("nav.settings");
      expect(navIds).toContain("nav.catalog");
      expect(navIds).toContain("nav.import");
    });

    it("activates and deactivates all capability plugins cleanly", async () => {
      const seam = createFeatureComposition();
      seam.registerPlugins([
        collaborationPluginDescriptor,
        settingsPluginDescriptor,
        catalogPluginDescriptor,
        importPluginDescriptor,
      ]);
      seam.bindService("collaborationService", mockCollaborationService);

      const composed = seam.compose();

      await expect(composed.activateAll({ user: "test-user" })).resolves.toBeUndefined();
      await expect(composed.deactivateAll({ user: "test-user" })).resolves.toBeUndefined();
    });
  });
});
