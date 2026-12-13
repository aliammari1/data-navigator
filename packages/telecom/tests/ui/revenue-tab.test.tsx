import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as queries from "../../src/domain/queries";
import type { ChannelDef } from "../../src/domain/report-engine";
import { DEFAULT_MAPPING } from "../../src/domain/session-store";
import { RevenueTab } from "../../src/ui/components/revenue-tab";

vi.mock("../../src/domain/queries", () => ({
  fetchSpecChannelStats: vi.fn(),
  fetchStatusAmounts: vi.fn(),
  detectAvailableColumns: vi.fn().mockResolvedValue(["BRAND_D", "ACCOUNT_LAYER_ID"]),
}));

// Mock EChart to avoid canvas rendering issues in jsdom
vi.mock("@dn/visualization/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dn/visualization/ui")>()),
  EChart: ({
    option,
    onClick,
  }: {
    option?: { series?: Array<{ type?: string; name?: string }> };
    onClick?: (event: { dataType: string; data: { name: string } }) => void;
  }) => (
    <div data-testid="echart-mock">
      {option?.series?.[0]?.type}:{option?.series?.[0]?.name}
      <button
        type="button"
        onClick={() => onClick?.({ dataType: "node", data: { name: "family:bill_payment" } })}
      >
        sankey-family
      </button>
      <button
        type="button"
        onClick={() =>
          onClick?.({ dataType: "node", data: { name: "channel:bill_payment:IZIPAY" } })
        }
      >
        sankey-channel
      </button>
    </div>
  ),
}));

describe("RevenueTab component", () => {
  it("queries the selected replay date instead of the whole table", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [],
      total: { canal: "TOTAL (tous canaux)", nombre: 0, montant: 0 },
    });

    render(
      <RevenueTab
        getTableName={() => "test_telecom"}
        mapping={DEFAULT_MAPPING}
        dateFrom="2026-11-01"
        dateTo="2026-11-01"
      />,
    );

    await waitFor(() => expect(queries.fetchSpecChannelStats).toHaveBeenCalled());
    const args = vi.mocked(queries.fetchSpecChannelStats).mock.calls[0];
    expect(args.slice(2, 4)).toEqual(["2026-11-01", "2026-11-01"]);
  });

  it("renders editorial verdict, Sankey money-flow, and accounting reconciliation", async () => {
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

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);

    expect(screen.getByRole("heading", { name: "Revenu" })).toBeInTheDocument();
    expect((await screen.findAllByText("POSTE MOBIDINAR")).length).toBeGreaterThan(0);

    // Editorial verdict & reconciliation
    expect(screen.getAllByText("Revenu net monétisé").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Volume brut")).toBeInTheDocument();
    expect(screen.getByText("Flux exclus")).toBeInTheDocument();
    expect(screen.getByText("Taux monétisé")).toBeInTheDocument();

    // Live Sankey flow chart
    expect(screen.getByTestId("echart-mock")).toHaveTextContent("sankey:Flux monétaire");

    // Reconciliation footer
    expect(screen.getByText("Volume brut (toutes lignes)")).toBeInTheDocument();
    expect(screen.getByText("Moins : flux non-revenu (exclus)")).toBeInTheDocument();
  });

  it("filters channels by revenue type in Grand Livre view", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [
        { canal: "Espaces TT", nombre: 150, montant: 3000 },
        { canal: "USSD 170", nombre: 50, montant: 500 },
      ],
      total: { canal: "TOTAL (tous canaux)", nombre: 200, montant: 3500 },
    });

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);

    fireEvent.click(screen.getByRole("tab", { name: /Grand Livre/i }));
    expect((await screen.findAllByText("Espaces TT")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("USSD 170").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /^Revenu$/i }));
    const tableBody = document.querySelector("tbody");
    expect(tableBody?.textContent).toContain("Espaces TT");
    expect(tableBody?.textContent).not.toContain("USSD 170");

    fireEvent.click(screen.getByRole("button", { name: /^Non-revenu$/i }));
    expect(tableBody?.textContent).not.toContain("Espaces TT");
    expect(tableBody?.textContent).toContain("USSD 170");
  });

  it("unfolds SQL audit detail inline beneath the clicked channel row", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockResolvedValue({
      rows: [
        { canal: "Espaces TT", nombre: 150, montant: 3000 },
        { canal: "USSD 170", nombre: 50, montant: 500 },
      ],
      total: { canal: "TOTAL (tous canaux)", nombre: 200, montant: 3500 },
    });

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);

    const rowBtn = await screen.findByRole("button", { name: "USSD 170" });
    fireEvent.click(rowBtn);

    expect(rowBtn).toHaveAttribute("aria-expanded", "true");
    const region = screen.getByRole("region", { name: /Audit du canal USSD 170/i });
    expect(region).toBeInTheDocument();
    expect(region.textContent).toMatch(/Marque|Couche/i);
    expect(region.textContent).not.toMatch(/TRY_CAST/i);
  });

  it("renders all 4 spec families simultaneously and filters via family pills", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockImplementation(async (_table, channels) => ({
      rows: (channels as Array<ChannelDef & { family?: string }>).map((slice) => ({
        canal: slice.name,
        nombre: slice.name === "IZIPAY" && slice.family === "Bill Payment" ? 531 : 0,
        montant: slice.name === "IZIPAY" && slice.family === "Bill Payment" ? 17804.47 : 0,
      })),
      total: { canal: "TOTAL (tous canaux)", nombre: 531, montant: 17804.47 },
    }));

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);

    expect((await screen.findAllByText("IZIPAY")).length).toBeGreaterThan(0);

    const sectionCount = (label: string) => screen.queryAllByText(label).length;
    expect(sectionCount("Fixe · TTCASH")).toBeGreaterThan(0);

    const pill = screen.getByRole("button", { name: "Bill Payment" });
    fireEvent.click(pill);
    expect(sectionCount("Fixe · TTCASH")).toBe(0);
    expect(screen.getAllByText("IZIPAY").length).toBeGreaterThan(0);
    expect(pill).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows an empty state instead of unfiltered totals when no channel matches the search", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockImplementation(async (_table, channels) => ({
      rows: (channels as Array<ChannelDef & { family?: string }>).map((slice) => ({
        canal: slice.name,
        nombre: slice.name === "IZIPAY" ? 531 : 0,
        montant: slice.name === "IZIPAY" ? 17804.47 : 0,
      })),
      total: { canal: "TOTAL (tous canaux)", nombre: 531, montant: 17804.47 },
    }));

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);
    expect((await screen.findAllByText("IZIPAY")).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByRole("textbox", { name: "Rechercher un canal" }), {
      target: { value: "zzz-no-match" },
    });

    expect({
      empty: screen.queryByText("Aucun canal ne correspond à la recherche.") !== null,
      section: screen.queryAllByText("Fixe · TTCASH").length,
    }).toEqual({ empty: true, section: 0 });
  });

  it("narrows the ledger to a family when its flow node is clicked, and clears the filter from the chip", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockImplementation(async (_table, channels) => ({
      rows: (channels as Array<ChannelDef & { family?: string }>).map((slice) => ({
        canal: slice.name,
        nombre:
          slice.name === "IZIPAY"
            ? 531
            : slice.name === "SMT"
              ? 200
              : slice.name === "Espaces TT"
                ? 100
                : 0,
        montant:
          slice.name === "IZIPAY"
            ? 17804.47
            : slice.name === "SMT" || slice.name === "Espaces TT"
              ? 2000
              : 0,
      })),
      total: { canal: "TOTAL (tous canaux)", nombre: 831, montant: 21804.47 },
    }));

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);
    expect((await screen.findAllByText("IZIPAY")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: /Grand Livre/i }));

    const body = () => document.querySelector("tbody")?.textContent ?? "";
    const before = body();
    fireEvent.click(screen.getByRole("button", { name: "sankey-family" }));
    const filtered = body();
    fireEvent.click(screen.getByRole("button", { name: "Retirer le filtre Bill Payment" }));

    expect({
      before: before.includes("Espaces TT"),
      filtered: filtered.includes("Espaces TT"),
      kept: filtered.includes("IZIPAY") && filtered.includes("SMT"),
      cleared: body().includes("Espaces TT"),
    }).toEqual({ before: true, filtered: false, kept: true, cleared: true });
  });

  it("narrows the ledger to a clicked channel and clears that filter from the chip", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockImplementation(async (_table, channels) => ({
      rows: (channels as Array<ChannelDef & { family?: string }>).map((slice) => ({
        canal: slice.name,
        nombre:
          slice.name === "IZIPAY"
            ? 531
            : slice.name === "SMT"
              ? 200
              : slice.name === "Espaces TT"
                ? 100
                : 0,
        montant:
          slice.name === "IZIPAY"
            ? 17804.47
            : slice.name === "SMT" || slice.name === "Espaces TT"
              ? 2000
              : 0,
      })),
      total: { canal: "TOTAL (tous canaux)", nombre: 831, montant: 21804.47 },
    }));

    render(<RevenueTab getTableName={() => "test_telecom"} mapping={DEFAULT_MAPPING} />);
    expect((await screen.findAllByText("IZIPAY")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: /Grand Livre/i }));

    const body = () => document.querySelector("tbody")?.textContent ?? "";
    const before = body();
    fireEvent.click(screen.getByRole("button", { name: "sankey-channel" }));
    const filtered = body();
    fireEvent.click(
      screen.getByRole("button", { name: "Retirer le filtre Bill Payment · IZIPAY" }),
    );

    expect({
      before: before.includes("SMT"),
      filtered: filtered.includes("SMT"),
      kept: filtered.includes("IZIPAY"),
      cleared: body().includes("SMT"),
    }).toEqual({ before: true, filtered: false, kept: true, cleared: true });
  });

  it("computes the revenue state, the status totals and the previous day for the selected day", async () => {
    vi.mocked(queries.fetchSpecChannelStats).mockImplementation(async (_table, slices) => ({
      rows: slices.map((slice) => ({ canal: slice.name, nombre: 0, montant: 0 })),
      total: { canal: "TOTAL (tous canaux)", nombre: 0, montant: 0 },
    }));
    vi.mocked(queries.fetchStatusAmounts).mockResolvedValue(null);

    render(
      <RevenueTab
        getTableName={() => "test_telecom"}
        mapping={DEFAULT_MAPPING}
        dateFrom="2026-11-12"
        dateTo="2026-11-12"
      />,
    );

    expect(await screen.findByText(/Période : 12 nov\.? 2026/)).toBeInTheDocument();
    const datesOf = (calls: ReadonlyArray<ReadonlyArray<unknown>>, from: number) =>
      calls.map((call) => `${call[from]}..${call[from + 1]}`).sort();
    expect({
      channels: datesOf(vi.mocked(queries.fetchSpecChannelStats).mock.calls, 2),
      status: datesOf(vi.mocked(queries.fetchStatusAmounts).mock.calls, 1),
    }).toEqual({
      channels: ["2026-11-11..2026-11-11", "2026-11-12..2026-11-12"],
      status: ["2026-11-11..2026-11-11", "2026-11-12..2026-11-12"],
    });
  });
});
