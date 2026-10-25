import { PluginRegistry } from "@dn/plugin-sdk";
import { describe, expect, it } from "vitest";
import { AnalyticsSummaryGrid, analyticsPluginDescriptor } from "../src/plugin/index.js";

describe("analyticsPluginDescriptor", () => {
  it("has valid metadata and description", () => {
    expect(analyticsPluginDescriptor.id).toBe("analytics");
    expect(analyticsPluginDescriptor.name).toBe("Analytics & Metrics");
    expect(analyticsPluginDescriptor.version).toBe("1.0.0");
    expect(analyticsPluginDescriptor.description).toBe(
      "Analytical summaries, KPI metric cards, and dashboard calculations",
    );
  });

  it("defines screen contribution for analytics overview with aligned route", () => {
    const screens = analyticsPluginDescriptor.contributions?.screens;
    expect(screens).toBeDefined();
    expect(Array.isArray(screens)).toBe(true);
    expect(screens?.length).toBeGreaterThan(0);

    const overviewScreen = screens?.find((s) => s.id === "analytics.overview");
    expect(overviewScreen).toBeDefined();
    expect(overviewScreen?.title).toBe("Analytics Overview");
    expect(overviewScreen?.route).toBe("/dashboard/analytics");
    expect(overviewScreen?.icon).toBe("BarChart3");
    expect(overviewScreen?.component).toBe(AnalyticsSummaryGrid);
  });

  it("defines command for refresh with keybinding and executable handler", async () => {
    const commands = analyticsPluginDescriptor.contributions?.commands;
    expect(commands).toBeDefined();
    const commandIds = commands?.map((c) => c.id);
    expect(commandIds).toContain("analytics.refresh");

    const refreshCmd = commands?.find((c) => c.id === "analytics.refresh");
    expect(refreshCmd).toBeDefined();
    expect(refreshCmd?.title).toBe("Refresh Analytics");
    expect(refreshCmd?.category).toBe("Analytics");
    expect(refreshCmd?.keybinding).toBe("Mod+Shift+R");
    expect(typeof refreshCmd?.handler).toBe("function");

    const result = await refreshCmd?.handler?.();
    expect(result).toEqual({ action: "refresh_analytics" });
  });

  it("defines navigation item for analytics with aligned route and icon", () => {
    const nav = analyticsPluginDescriptor.contributions?.navigation;
    expect(nav).toBeDefined();
    expect(nav?.length).toBeGreaterThan(0);

    const navItem = nav?.find((n) => n.id === "nav.analytics");
    expect(navItem).toBeDefined();
    expect(navItem?.label).toBe("Analytics");
    expect(navItem?.path).toBe("/dashboard/analytics");
    expect(navItem?.icon).toBe("BarChart3");
    expect(navItem?.order).toBe(40);
  });

  it("registers cleanly with PluginRegistry and exposes all contributions", () => {
    const registry = new PluginRegistry();
    registry.register(analyticsPluginDescriptor);

    expect(registry.hasPlugin("analytics")).toBe(true);
    expect(registry.getPlugin("analytics")).toBe(analyticsPluginDescriptor);

    // Verify screens registered
    const registeredScreens = registry.getScreens();
    const registeredOverview = registeredScreens.find((s) => s.id === "analytics.overview");
    expect(registeredOverview).toBeDefined();
    expect(registeredOverview?.route).toBe("/dashboard/analytics");
    expect(registeredOverview?.component).toBe(AnalyticsSummaryGrid);

    // Verify commands registered and executable
    const registeredCommands = registry.getCommands();
    const registeredCmd = registeredCommands.find((c) => c.id === "analytics.refresh");
    expect(registeredCmd).toBeDefined();
    expect(registeredCmd?.handler?.()).toEqual({ action: "refresh_analytics" });

    // Verify navigation registered
    const registeredNav = registry.getNavigation();
    const registeredNavItem = registeredNav.find((n) => n.id === "nav.analytics");
    expect(registeredNavItem).toBeDefined();
    expect(registeredNavItem?.path).toBe("/dashboard/analytics");
    expect(registeredNavItem?.order).toBe(40);

    // Service check should pass since no required services are mandated
    const checkResult = registry.checkPluginServices("analytics", []);
    expect(checkResult.valid).toBe(true);
    expect(checkResult.missing).toEqual([]);
  });
});
