import { describe, expect, it } from "vitest";
import { getNavBreadcrumbs } from "@/features/dashboard-shell/nav/nav-breadcrumbs";
import { NAV_SECTIONS } from "@/features/dashboard-shell/nav/nav-config";
import { TELECOM_TABS } from "@/features/telecom/components/telecom-tab-strip";

describe("Cross-Page UI Consistency", () => {
  describe("Telecom Tab Strip & Navigation Consistency", () => {
    it("ensures TELECOM_TABS match the sidebar NAV_SECTIONS and breadcrumb labels exactly", () => {
      const rapportSection = NAV_SECTIONS.find((s) => s.label === "Rapport");
      expect(rapportSection).toBeDefined();

      const sidebarItems = rapportSection?.items ?? [];
      const sidebarTitlesBySeg = new Map<string, string>();
      for (const item of sidebarItems) {
        const seg = item.href.replace("/dashboard/telecom-report/", "");
        sidebarTitlesBySeg.set(seg, item.title);
      }

      for (const tab of TELECOM_TABS) {
        const expectedTitle = sidebarTitlesBySeg.get(tab.seg);
        expect(expectedTitle).toBeDefined();
        expect(tab.label).toBe(expectedTitle);

        // Check breadcrumbs resolve to the same label
        const crumbs = getNavBreadcrumbs(`/dashboard/telecom-report/${tab.seg}`);
        const lastCrumb = crumbs[crumbs.length - 1];
        expect(lastCrumb.label).toBe(tab.label);
      }
    });

    it("specifically verifies that grid, period, and config tabs use canonical French terms", () => {
      const gridTab = TELECOM_TABS.find((t) => t.seg === "grid");
      expect(gridTab?.label).toBe("Données brutes");

      const periodTab = TELECOM_TABS.find((t) => t.seg === "period");
      expect(periodTab?.label).toBe("Période");

      const configTab = TELECOM_TABS.find((t) => t.seg === "config");
      expect(configTab?.label).toBe("Configuration");
    });
  });

  describe("Breadcrumb & Document Title Template Alignment", () => {
    it("ensures all routes produce non-empty breadcrumbs with valid section mappings", () => {
      const testRoutes = [
        "/dashboard/telecom-report/overview",
        "/dashboard/telecom-report/canals",
        "/dashboard/telecom-report/analysis",
        "/dashboard/telecom-report/grid",
        "/dashboard/telecom-report/period",
        "/dashboard/telecom-report/history",
        "/dashboard/telecom-report/config",
        "/dashboard/moudir",
        "/dashboard/upload",
        "/dashboard/folders",
        "/dashboard/collaborative",
        "/dashboard/settings",
      ];

      for (const route of testRoutes) {
        const crumbs = getNavBreadcrumbs(route);
        expect(crumbs.length).toBeGreaterThanOrEqual(1);
        expect(crumbs.every((c) => c.label.length > 0)).toBe(true);
      }
    });
  });
});
