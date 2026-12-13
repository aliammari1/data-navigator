import { documentsPluginDescriptor } from "@dn/documents/plugin";
import { settingsPluginDescriptor } from "@dn/settings/plugin";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isFeatureAvailable,
  useFeatureCompositionStore,
} from "../../src/composition/host-features";
import { composeFeatures, createFeatureComposition } from "../../src/composition/index";
import { ACTIVE_PLUGIN_DESCRIPTORS, HOST_PLUGINS } from "../../src/composition/plugins.config";

const hostServices = {
  collaborationService: { connect: vi.fn(), disconnect: vi.fn(), createWorkspace: vi.fn() },
};

afterEach(() => {
  useFeatureCompositionStore.getState().reset();
});

describe("@dn/documents plugin composition", () => {
  it("is registered exactly once through the host plugin config and composes without duplicates", () => {
    const registrations = HOST_PLUGINS.filter((entry) => entry.descriptor.id === "documents");
    expect(registrations.map((entry) => entry.descriptor)).toEqual([documentsPluginDescriptor]);

    const ids = ACTIVE_PLUGIN_DESCRIPTORS.map((descriptor) => descriptor.id);
    expect(ids.filter((id) => id === "documents")).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);

    const composed = createFeatureComposition({
      plugins: ACTIVE_PLUGIN_DESCRIPTORS,
      services: hostServices,
    }).compose();
    expect({
      screens: composed.screens.filter((screen) => screen.id === "documents.templates").length,
      navigation: composed.navigation.filter((nav) => nav.id === "nav.documents").length,
      commands: composed.commands.filter((command) => command.id === "documents.new").length,
    }).toEqual({ screens: 1, navigation: 1, commands: 1 });
  });

  it("omits every documents contribution when the plugin is disabled", () => {
    const enabledOnly = ACTIVE_PLUGIN_DESCRIPTORS.filter(
      (descriptor) => descriptor.id !== "documents",
    );
    const composed = createFeatureComposition({
      plugins: enabledOnly,
      services: hostServices,
    }).compose();
    expect({
      screen: composed.getScreen("documents.templates"),
      command: composed.getCommand("documents.new"),
      navigation: composed.navigation.some((nav) => nav.id === "nav.documents"),
    }).toEqual({ screen: undefined, command: undefined, navigation: false });

    expect(isFeatureAvailable("documents")).toBe(true);
    useFeatureCompositionStore.getState().setFeatureEnabled("documents", false);
    expect(isFeatureAvailable("documents")).toBe(false);
  });

  it("rolls back an activated documents plugin in reverse order when a later plugin fails", async () => {
    const order: string[] = [];
    const documents = {
      ...documentsPluginDescriptor,
      activate: vi.fn(async () => {
        order.push("documents:activate");
      }),
      deactivate: vi.fn(async () => {
        order.push("documents:deactivate");
      }),
    };
    const settings = {
      ...settingsPluginDescriptor,
      activate: vi.fn(async () => {
        order.push("settings:activate");
      }),
      deactivate: vi.fn(async () => {
        order.push("settings:deactivate");
      }),
    };
    const failing = {
      id: "failing",
      name: "Failing",
      version: "1.0.0",
      activate: vi.fn(async () => {
        order.push("failing:activate");
        throw new Error("activation failed");
      }),
      deactivate: vi.fn(),
    };

    const composed = composeFeatures([documents, settings, failing], {});
    await expect(composed.activateAll({})).rejects.toThrow("activation failed");

    expect(order).toEqual([
      "documents:activate",
      "settings:activate",
      "failing:activate",
      "settings:deactivate",
      "documents:deactivate",
    ]);
    expect(failing.deactivate).not.toHaveBeenCalled();
  });
});
