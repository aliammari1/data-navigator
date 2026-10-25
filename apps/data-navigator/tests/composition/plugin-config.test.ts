import { describe, expect, it } from "vitest";
import {
  ACTIVE_PLUGIN_DESCRIPTORS,
  getPluginForAppId,
  HOST_PLUGINS,
  isPluginConfigured,
} from "../../src/composition/plugins.config.js";
import {
  isFeatureAvailable,
  useFeatureCompositionStore,
} from "../../src/features/dashboard-shell/shell/feature-composition.js";
import { DESKTOP_APPS, getApp } from "../../src/features/desktop/core/app-registry.js";

describe("Option 1: Config-Driven Dynamic Plugin Registry", () => {
  it("centralizes all active feature plugins in HOST_PLUGINS", () => {
    expect(HOST_PLUGINS.length).toBeGreaterThanOrEqual(6);
    const pluginIds = HOST_PLUGINS.map((p) => p.descriptor.id);
    expect(pluginIds).toContain("collaboration");
    expect(pluginIds).toContain("catalog");
    expect(pluginIds).toContain("data-import");
    expect(pluginIds).toContain("settings");
    expect(pluginIds).toContain("analytics");
    expect(pluginIds).toContain("documents");
  });

  it("filters active plugin descriptors without requiring host file changes", () => {
    const activeIds = ACTIVE_PLUGIN_DESCRIPTORS.map((d) => d.id);
    expect(activeIds).toContain("catalog");
    expect(activeIds).toContain("settings");
    expect(activeIds).toContain("data-import");

    expect(isPluginConfigured("catalog")).toBe(true);
    expect(isPluginConfigured("settings")).toBe(true);
    expect(isPluginConfigured("non-existent-plugin")).toBe(false);
  });

  it("maps desktop app window IDs to plugin registrations", () => {
    const catalogReg = getPluginForAppId("folders");
    expect(catalogReg).toBeDefined();
    expect(catalogReg?.descriptor.id).toBe("catalog");

    const settingsReg = getPluginForAppId("settings");
    expect(settingsReg).toBeDefined();
    expect(settingsReg?.descriptor.id).toBe("settings");

    const importReg = getPluginForAppId("upload");
    expect(importReg).toBeDefined();
    expect(importReg?.descriptor.id).toBe("data-import");
  });

  it("dynamically resolves contributed screen IDs to host desktop apps", () => {
    // Screen contribution for catalog: 'catalog.explorer' -> 'folders' app
    const catalogApp = getApp("catalog.explorer");
    expect(catalogApp).toBeDefined();
    expect(catalogApp?.id).toBe("folders");
    expect(catalogApp?.title).toBe("Catalogue");

    // Screen contribution for settings: 'settings.view' -> 'settings' app
    const settingsApp = getApp("settings.view");
    expect(settingsApp).toBeDefined();
    expect(settingsApp?.id).toBe("settings");

    // Screen contribution for import: 'import.wizard' -> 'upload' app
    const importApp = getApp("import.wizard");
    expect(importApp).toBeDefined();
    expect(importApp?.id).toBe("upload");
  });

  it("respects feature composition availability dynamically", () => {
    expect(isFeatureAvailable("catalog")).toBe(true);

    // Disable feature in store
    useFeatureCompositionStore.getState().setFeatureEnabled("catalog", false);
    expect(isFeatureAvailable("catalog")).toBe(false);

    // When disabled, getApp for the screen returns undefined
    expect(getApp("catalog.explorer")).toBeUndefined();

    // Reset store back to enabled
    useFeatureCompositionStore.getState().reset();
    expect(isFeatureAvailable("catalog")).toBe(true);
    expect(getApp("catalog.explorer")).toBeDefined();
  });
});
