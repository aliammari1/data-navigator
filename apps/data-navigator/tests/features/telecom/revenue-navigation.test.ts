import { describe, expect, it } from "vitest";
import { NAV_SECTIONS } from "@/features/dashboard-shell/nav/nav-config";
import { TELECOM_TABS } from "@/features/telecom/components/telecom-tab-strip";

describe("Revenue navigation integration", () => {
  it("includes 'Revenu' item under Rapport in NAV_SECTIONS", () => {
    const rapportSection = NAV_SECTIONS.find((sec) => sec.label === "Rapport");
    expect(rapportSection).toBeDefined();

    const revenueItem = rapportSection?.items.find(
      (item) => item.href === "/dashboard/telecom-report/revenue",
    );
    expect(revenueItem).toBeDefined();
    expect(revenueItem?.title).toBe("Revenu");
    expect(revenueItem?.minRole).toBe("viewer");
  });

  it("includes 'revenue' in TELECOM_TABS", () => {
    const revenueTab = TELECOM_TABS.find((tab) => tab.seg === "revenue");
    expect(revenueTab).toBeDefined();
    expect(revenueTab?.label).toBe("Revenu");
  });
});
