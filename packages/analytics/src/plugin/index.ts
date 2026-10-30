import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { AnalyticsSummaryGrid } from "../components/AnalyticsSummaryGrid.js";

/**
 * Feature plugin descriptor for Analytics capability.
 * Provides analytical summaries, metric overview screens, refresh commands, and navigation items.
 */
export const analyticsPluginDescriptor: FeaturePluginDescriptor = {
  id: "analytics",
  name: "Analytics & Metrics",
  version: "1.0.0",
  description: "Analytical summaries, KPI metric cards, and dashboard calculations",
  contributions: {
    screens: [
      {
        id: "analytics.overview",
        title: "Analytics Overview",
        route: "/dashboard/analytics",
        icon: "BarChart3",
        component: AnalyticsSummaryGrid,
        order: 40,
      },
    ],
    commands: [
      {
        id: "analytics.refresh",
        title: "Refresh Analytics",
        description: "Refresh analytical metrics and summaries",
        category: "Analytics",
        keybinding: "Mod+Shift+R",
        handler: () => ({ action: "refresh_analytics" }),
      },
    ],
    navigation: [
      {
        id: "nav.analytics",
        label: "Analytics",
        path: "/dashboard/analytics",
        icon: "BarChart3",
        order: 40,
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
export type { AnalyticsSummaryGridProps } from "../components/AnalyticsSummaryGrid.js";
export { AnalyticsSummaryGrid } from "../components/AnalyticsSummaryGrid.js";
