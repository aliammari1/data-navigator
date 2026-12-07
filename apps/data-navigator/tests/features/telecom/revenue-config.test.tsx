import "@/adapters/telecom/shell-host";
import { ConfigTab } from "@dn/telecom/ui/components/config-tab";
import { RevenueConfigPanel } from "@dn/telecom/ui/components/revenue-config-panel";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/adapters/routing/host-navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/adapters/routing/host-navigation")>()),
  useHostRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useHostPathname: () => "/dashboard/telecom-report/config",
}));

describe("Revenue configuration panel and ConfigTab integration", () => {
  it("renders revenue classification rules in RevenueConfigPanel", () => {
    render(<RevenueConfigPanel />);

    // Summary
    expect(screen.getByText(/Exclus du revenu \(Type Recharge\)/i)).toBeInTheDocument();

    // Check key channels and badges
    expect(screen.getAllByText("POSTE MOBIDINAR").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bonus DTone").length).toBeGreaterThan(0);
    expect(screen.getAllByText("USSD 170").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SMT").length).toBeGreaterThan(0);

    // Criteria descriptions
    expect(screen.getAllByText(/21692885417/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/21619111222/).length).toBeGreaterThan(0);
  });

  it("ConfigTab includes 'Config. Revenu' button and switches to revenue panel", async () => {
    render(
      <ConfigTab
        m={{}}
        rawStatuses={[]}
        statusMapping={[]}
        onStatusMappingChange={vi.fn()}
        tableName="test_table"
      />,
    );

    const revenueTabBtn = screen.getByRole("button", { name: /Config\. Revenu/i });
    expect(revenueTabBtn).toBeInTheDocument();

    fireEvent.click(revenueTabBtn);

    expect(
      await screen.findByText(/Configuration Type Recharge et KPI Revenu/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Type Recharge et KPI Revenu/i }),
    ).toBeInTheDocument();
  });
});
