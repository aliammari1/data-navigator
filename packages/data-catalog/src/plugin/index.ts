import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { CatalogExplorerView } from "../components/CatalogExplorerView.js";

/**
 * Feature plugin descriptor for the Data Catalog capability.
 * Provides dataset catalog explorer screens, catalog management commands, and navigation items.
 */
export const catalogPluginDescriptor: FeaturePluginDescriptor = {
  id: "catalog",
  name: "Data Catalog",
  version: "1.0.0",
  description: "Dataset catalog, folders hierarchy, and metadata explorer",
  contributions: {
    screens: [
      {
        id: "catalog.explorer",
        title: "Data Catalog",
        route: "/dashboard/catalog",
        icon: "Database",
        component: CatalogExplorerView,
      },
    ],
    commands: [
      {
        id: "catalog.new-folder",
        title: "New Catalog Folder",
        description: "Create a new folder in the data catalog",
        category: "Catalog",
        keybinding: "Mod+Shift+N",
        handler: () => ({ action: "create_folder" }),
      },
    ],
    navigation: [
      {
        id: "nav.catalog",
        label: "Catalog",
        path: "/dashboard/catalog",
        icon: "Database",
        order: 20,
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
export { CatalogExplorerView } from "../components/CatalogExplorerView.js";
