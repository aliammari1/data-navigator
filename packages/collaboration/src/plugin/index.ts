import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { CollaborationWorkspace } from "../components/CollaborationWorkspace.js";

/**
 * Feature plugin descriptor for real-time collaboration.
 * Provides workspace screens, collaboration commands, and navigation items.
 */
export const collaborationPluginDescriptor: FeaturePluginDescriptor = {
  id: "collaboration",
  name: "Real-time Collaboration",
  version: "1.0.0",
  description: "Real-time presence, comments, and collaborative workspace",
  requiredServices: ["collaborationService"],
  contributions: {
    screens: [
      {
        id: "collaboration.workspace",
        title: "Collaborative Workspace",
        route: "/dashboard/collaborative",
        icon: "Users",
        component: CollaborationWorkspace,
        order: 50,
        metadata: {
          requiresAuth: true,
        },
      },
    ],
    commands: [
      {
        id: "collab.invite",
        title: "Invite Collaborator",
        description: "Open the collaborator invitation dialog",
        category: "Collaboration",
        keybinding: "Mod+Alt+I",
        handler: () => ({ action: "open_invite_dialog" }),
      },
      {
        id: "collab.toggle-panel",
        title: "Toggle Collaboration Panel",
        description: "Show or hide the real-time collaboration side panel",
        category: "Collaboration",
        keybinding: "Mod+Alt+C",
        handler: () => ({ action: "toggle_panel" }),
      },
    ],
    navigation: [
      {
        id: "nav.collaboration",
        label: "Collaboration",
        path: "/dashboard/collaborative",
        icon: "Users",
        order: 50,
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
