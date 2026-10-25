import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";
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
      expect(collabNav?.path).toBe("/workspace/collab");
      expect(collabNav?.href).toBe("/workspace/collab");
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
      expect(screen?.route).toBe("/workspace/collab");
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
});
