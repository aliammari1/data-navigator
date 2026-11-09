import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RevenueTab } from "@/features/telecom/components/revenue-tab";
import * as queries from "@/features/telecom/lib/queries";

vi.mock("@/features/telecom/lib/queries", () => ({
  fetchSpecChannelStats: vi.fn(),
  detectAvailableColumns: vi.fn().mockResolvedValue(["BRAND_D", "ACCOUNT_LAYER_ID"]),
}));

// Mock EChart to avoid canvas rendering issues in jsdom
vi.mock("@/features/telecom/components/echart", () => ({
  EChart: ({ option }: { option?: { series?: Array<{ name?: string }> } }) => (
    <div data-testid="echart-mock">{JSON.stringify(option?.series?.[0]?.name)}</div>
  ),
}));

describe("RevenueTab component", () => {
  it("renders revenue KPIs and leaders in summary view", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [
        { canal: "Espaces TT", nombre: 150, montant: 3000 },
        { canal: "USSD 170", nombre: 50, montant: 500 },
        { canal: "SMT", nombre: 80, montant: 1200 },
        { canal: "Bonus DTone", nombre: 20, montant: 100 },
        { canal: "POSTE MOBIDINAR", nombre: 60, montant: 900 },
      ],
      total: { canal: "TOTAL (tous canaux)", nombre: 360, montant: 5700 },
    });

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={{}} />);

    expect(screen.getByRole("heading", { name: "Revenu" })).toBeInTheDocument();

    // Summary shows KPI ribbon and leader channels
    expect((await screen.findAllByText("POSTE MOBIDINAR")).length).toBeGreaterThan(0);
    expect(screen.getByText("Revenu net")).toBeInTheDocument();
    expect(screen.getAllByText(/Non-revenu/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Monétisation")).toBeInTheDocument();
    expect(screen.getByText("Volume total")).toBeInTheDocument();

    // Ledger channels are not shown until the Grand Livre perspective is selected
    expect(document.querySelector("tbody")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Grand Livre/i }));
    expect(screen.getAllByText("Bonus DTone").length).toBeGreaterThanOrEqual(1);
  });

  it("filters channels by revenue type using toggle group", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [
        { canal: "Espaces TT", nombre: 150, montant: 3000 },
        { canal: "USSD 170", nombre: 50, montant: 500 },
      ],
      total: { canal: "TOTAL (tous canaux)", nombre: 200, montant: 3500 },
    });

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={{}} />);

    fireEvent.click(screen.getByRole("tab", { name: /Grand Livre/i }));
    expect((await screen.findAllByText("Espaces TT")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("USSD 170").length).toBeGreaterThanOrEqual(1);

    // Click "Revenu" toggle button
    const revenueToggle = screen.getByRole("button", { name: /^Revenu$/i });
    fireEvent.click(revenueToggle);

    // In table rows, USSD 170 should not be present
    const tableBody = document.querySelector("tbody");
    expect(tableBody?.textContent).toContain("Espaces TT");
    expect(tableBody?.textContent).not.toContain("USSD 170");

    // Click "Non-Revenu" toggle button
    const nonRevenueToggle = screen.getByRole("button", { name: /^Non-revenu$/i });
    fireEvent.click(nonRevenueToggle);

    expect(tableBody?.textContent).not.toContain("Espaces TT");
    expect(tableBody?.textContent).toContain("USSD 170");
  });

  it("allows selecting a channel to view contextual detail", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [
        { canal: "Espaces TT", nombre: 150, montant: 3000 },
        { canal: "USSD 170", nombre: 50, montant: 500 },
      ],
      total: { canal: "TOTAL (tous canaux)", nombre: 200, montant: 3500 },
    });

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={{}} />);

    fireEvent.click(screen.getByRole("tab", { name: /Grand Livre/i }));
    const esp = await screen.findAllByText("Espaces TT");
    fireEvent.click(esp[0]);

    expect(screen.getAllByText("Ticket moyen").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/SQL :/i)).toBeInTheDocument();
  });

  it("switches perspective to Cascade Monétaire and renders waterfall breakdown", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [
        { canal: "Espaces TT", nombre: 150, montant: 3000 },
        { canal: "USSD 170", nombre: 50, montant: 500 },
      ],
      total: { canal: "TOTAL (tous canaux)", nombre: 200, montant: 3500 },
    });

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={{}} />);

    // Waterfall is hidden by default; selecting the Cascade tab reveals it.
    expect(screen.queryByText("Volume brut")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Cascade/i }));

    expect(await screen.findByText("Cascade monétaire")).toBeInTheDocument();
    expect(screen.getByText("Volume brut")).toBeInTheDocument();
    expect(screen.getByText("Maintenance Interne (USSD 170)")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Cascade/i })).toHaveAttribute("aria-selected", "true");
  });

  it("renders revenue groups breakdown when global canals are provided", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [{ canal: "Espaces TT", nombre: 100, montant: 2000 }],
      total: { canal: "TOTAL (tous canaux)", nombre: 100, montant: 2000 },
    });

    const mockCanals = [
      { key: "voice_fixed_ttcash", total: 100, success: 95, amount: 2000, successRate: 95 },
      { key: "bill_payment", total: 40, success: 38, amount: 1500, successRate: 95 },
    ] as never[];

    render(
      <RevenueTab getTableName={() => "test_telecom"} mapping={{}} canals={mockCanals as never} />,
    );

    expect(await screen.findByText("Groupes de revenu")).toBeInTheDocument();
    expect(screen.getByText("Recharge")).toBeInTheDocument();
    expect(screen.getByText("Bill Payment")).toBeInTheDocument();
  });
});
