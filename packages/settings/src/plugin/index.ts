import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { SettingsView } from "../components/SettingsView.js";

/**
 * Feature plugin descriptor for settings and preferences.
 * Provides settings screens, configuration commands, and navigation items.
 */
export const settingsPluginDescriptor: FeaturePluginDescriptor = {
  id: "settings",
  name: "Settings",
  version: "1.0.0",
  description: "Application preferences, theme, and storage settings",
  contributions: {
    screens: [
      {
        id: "settings.view",
        title: "Settings",
        route: "/dashboard/settings",
        icon: "Settings",
        component: SettingsView,
        order: 90,
      },
    ],
    commands: [
      {
        id: "settings.open",
        title: "Open Settings",
        description: "Open application preferences and settings",
        category: "Preferences",
        keybinding: "Mod+,",
        handler: () => ({ action: "open_settings", route: "/dashboard/settings" }),
      },
    ],
    navigation: [
      {
        id: "nav.settings",
        label: "Settings",
        path: "/dashboard/settings",
        icon: "Settings",
        order: 90,
      },
    ],
  },
};

export type {
  AllServicesCheckResult,
  CommandContribution,
  ContributionType,
  FeaturePluginDescriptor,
  NavigationContribution,
  PluginContributions,
  PluginLifecycleHooks,
  ScreenContribution,
  ServiceCheckResult,
  SettingsContribution,
} from "@dn/plugin-sdk";
export type { SettingsTab, SettingsViewProps } from "../components/SettingsView.js";
export { SettingsView } from "../components/SettingsView.js";
