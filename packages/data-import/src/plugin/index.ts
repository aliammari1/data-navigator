import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { DataImportWizard } from "../components/DataImportWizard.js";

/**
 * Feature plugin descriptor for Data Import capability.
 * Provides data import wizard screens, file ingestion commands, and navigation items.
 */
export const importPluginDescriptor: FeaturePluginDescriptor = {
  id: "data-import",
  name: "Data Import",
  version: "1.0.0",
  description: "Dataset ingestion, CSV/delimited sniffing, and import wizard",
  contributions: {
    screens: [
      {
        id: "import.wizard",
        title: "Data Import Wizard",
        route: "/dashboard/import",
        icon: "Upload",
        component: DataImportWizard,
        order: 30,
      },
    ],
    commands: [
      {
        id: "import.open-file",
        title: "Import File",
        description: "Open file dialog to import a dataset",
        category: "Import",
        keybinding: "Mod+O",
        handler: () => ({ action: "open_file" }),
      },
    ],
    navigation: [
      {
        id: "nav.import",
        label: "Import",
        path: "/dashboard/import",
        icon: "Upload",
        order: 30,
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
export type { DataImportWizardProps, ImportCandidate } from "../components/DataImportWizard.js";
export { DataImportWizard } from "../components/DataImportWizard.js";
