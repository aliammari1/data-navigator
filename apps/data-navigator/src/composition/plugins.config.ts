import { analyticsPluginDescriptor } from "@dn/analytics/plugin";
import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";
import { catalogPluginDescriptor } from "@dn/data-catalog/plugin";
import { importPluginDescriptor } from "@dn/data-import/plugin";
import { documentsPluginDescriptor } from "@dn/documents/plugin";
import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { settingsPluginDescriptor } from "@dn/settings/plugin";
import type { HostServicePorts } from "./feature-composition";

/**
 * Host registration metadata for a feature plugin.
 */
export interface HostPluginRegistration {
  /** The portable plugin descriptor exporting screens, commands, and navigation contributions */
  readonly descriptor: FeaturePluginDescriptor;
  /** Whether the feature is enabled in this deployment (default: true) */
  readonly enabled?: boolean;
  /**
   * Optional desktop window appId this plugin maps to (e.g. 'folders', 'settings', 'upload').
   * If omitted, defaults to the plugin descriptor ID.
   */
  readonly desktopAppId?: string;
}

/**
 * ============================================================================
 * Central Plugin Configuration (Option 1: Config-Driven Dynamic Registry)
 * ============================================================================
 *
 * This is the SINGLE SOURCE OF TRUTH for all active feature plugins in the host.
 *
 * HOW TO REMOVE A FEATURE:
 * - Set `enabled: false` on its entry, OR comment out / remove its entry.
 * - The host application, dashboard shell, navigation sidebar, command palette,
 *   and desktop app registry will automatically omit the feature without
 *   requiring changes to any UI or registry files.
 *
 * HOW TO ADD A FEATURE:
 * - Add its descriptor object to this array.
 */
export const HOST_PLUGINS: readonly HostPluginRegistration[] = [
  {
    descriptor: collaborationPluginDescriptor,
    desktopAppId: collaborationPluginDescriptor.id,
    enabled: true,
  },
  {
    descriptor: catalogPluginDescriptor,
    desktopAppId: "folders",
    enabled: true,
  },
  {
    descriptor: importPluginDescriptor,
    desktopAppId: "upload",
    enabled: true,
  },
  {
    descriptor: settingsPluginDescriptor,
    desktopAppId: "settings",
    enabled: true,
  },
  {
    descriptor: analyticsPluginDescriptor,
    enabled: true,
  },
  {
    descriptor: documentsPluginDescriptor,
    enabled: true,
  },
];

/**
 * Filtered array of currently active plugin descriptors.
 */
export const ACTIVE_PLUGIN_DESCRIPTORS: readonly FeaturePluginDescriptor[] = HOST_PLUGINS.filter(
  (entry) => entry.enabled !== false,
).map((entry) => entry.descriptor);

/**
 * Fast lookup map from plugin ID to host registration.
 */
export const HOST_PLUGIN_BY_ID = new Map<string, HostPluginRegistration>(
  HOST_PLUGINS.map((entry) => [entry.descriptor.id, entry]),
);

/**
 * Fast lookup map from desktop app ID to host registration.
 */
export const HOST_PLUGIN_BY_APP_ID = new Map<string, HostPluginRegistration>(
  HOST_PLUGINS.map((entry) => [entry.desktopAppId ?? entry.descriptor.id, entry]),
);

/**
 * Checks whether a plugin is configured and active in the host registry.
 */
export function isPluginConfigured(pluginId: string): boolean {
  const reg = HOST_PLUGIN_BY_ID.get(pluginId);
  return reg !== undefined && reg.enabled !== false;
}

/**
 * Retrieves the active host registration for a given desktop app ID, if any.
 */
export function getPluginForAppId(appId: string): HostPluginRegistration | undefined {
  const reg = HOST_PLUGIN_BY_APP_ID.get(appId);
  if (!reg || reg.enabled === false) return undefined;
  return reg;
}

/**
 * Creates a typed host service port map for composition-time dependency injection.
 * Callers supply concrete host adapters (DuckDB query, storage, file save, workers,
 * native chat/settings command invokers) without introducing a global service locator.
 */
export function createHostServicePorts(ports: Partial<HostServicePorts> = {}): HostServicePorts {
  return { ...ports };
}

// Re-export plugin descriptors for consumer convenience
export {
  analyticsPluginDescriptor,
  catalogPluginDescriptor,
  collaborationPluginDescriptor,
  documentsPluginDescriptor,
  importPluginDescriptor,
  settingsPluginDescriptor,
};
