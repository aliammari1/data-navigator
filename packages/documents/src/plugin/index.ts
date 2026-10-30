import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { OfficeTemplateCard } from "../components/OfficeTemplateCard.js";

/**
 * Feature plugin descriptor for Documents capability.
 * Provides office templates, document card screens, creation commands, and navigation items.
 */
export const documentsPluginDescriptor: FeaturePluginDescriptor = {
  id: "documents",
  name: "Documents & Templates",
  version: "1.0.0",
  description: "Office document templates, binary generators, and export contracts",
  contributions: {
    screens: [
      {
        id: "documents.templates",
        title: "Document Templates",
        route: "/dashboard/documents",
        icon: "FileText",
        component: OfficeTemplateCard,
        order: 60,
      },
    ],
    commands: [
      {
        id: "documents.new",
        title: "New Document",
        description: "Create a new document from template",
        category: "Documents",
        keybinding: "Mod+Shift+D",
        handler: () => ({ action: "new_document" }),
      },
    ],
    navigation: [
      {
        id: "nav.documents",
        label: "Documents",
        path: "/dashboard/documents",
        icon: "FileText",
        order: 60,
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
export type { OfficeTemplateCardProps } from "../components/OfficeTemplateCard.js";
export { OfficeTemplateCard } from "../components/OfficeTemplateCard.js";
