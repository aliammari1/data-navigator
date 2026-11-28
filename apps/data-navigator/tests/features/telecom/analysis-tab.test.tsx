import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnalysisTab } from "@/features/telecom/components/analysis-tab";
import { DEEP_CANAL_HIERARCHY } from "@/features/telecom/lib/canal-hierarchy";
import { DEFAULT_MAPPING } from "@/features/telecom/store";
import type { OperatorRow } from "@/features/telecom/types";

vi.mock("@/features/telecom/components/hourly-chart", () => ({ HourlyChart: () => null }));

const sourceRows: OperatorRow[] = Array.from({ length: 12 }, (_, i) => ({
  operator: `216${String(i).padStart(8, "0")}`,
  accountName: `Boutique ${i}`,
  total: i + 1,
  success: i + 1,
  amount: i + 1,
  successRate: 100,
  accountType: "source",
}));

describe("AnalysisTab account ranking", () => {
  it("shows source names, changes the row limit, and toggles sort on the Total Tx header", async () => {
    const fetchSource = vi.fn().mockResolvedValue(sourceRows);
    const fetchDestination = vi.fn().mockResolvedValue([]);
    render(
      <AnalysisTab
        operators={[]}
        regions={[]}
        hourly={[]}
        kpi={{
          totalTransactions: 0,
          successCount: 0,
          declinedCount: 0,
          refundCount: 0,
          instanceCount: 0,
          submittedCount: 0,
          successRate: 0,
          totalAmount: 0,
          avgAmount: 0,
          avgProcessingMs: 0,
          uniqueCustomers: 0,
          peakHour: 0,
          topErrorCode: "—",
        }}
        m={DEFAULT_MAPPING}
        fetchOperators={vi.fn().mockResolvedValue([])}
        fetchRegions={vi.fn().mockResolvedValue([])}
        fetchOperatorsForGroup={fetchSource}
        fetchDestinationsForGroup={fetchDestination}
        fetchRegionsForGroup={vi.fn().mockResolvedValue([])}
        fetchCanalHourlyMatrix={vi.fn().mockResolvedValue([])}
      />,
    );

    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(13));
    expect(screen.getByText("Boutique 11")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: /top comptes/i }), {
      target: { value: "5" },
    });
    expect(screen.getAllByRole("row")).toHaveLength(6);
    fireEvent.change(screen.getByRole("combobox", { name: /top comptes/i }), {
      target: { value: "10" },
    });
    expect(screen.getAllByRole("row")).toHaveLength(11);
    fireEvent.click(screen.getByRole("button", { name: /Total Tx/i }));
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("Boutique 0")).toBeTruthy();
    expect(screen.queryByText(/Agents \/ Régions/)).toBeNull();
    expect(screen.queryByText(/Heatmap Activité/)).toBeNull();

    const level1 = screen.getByRole("group", { name: "Niveau 1 — Comptes" });
    const level2 = screen.getByRole("group", { name: "Niveau 2 — Catégorie de produits" });
    const level3 = screen.getByRole("group", { name: "Niveau 3 — Type de produits" });
    expect(within(level1).getByRole("button", { name: "Comptes Source" })).toBeTruthy();
    expect(within(level2).getByRole("button", { name: "Bill Payment" })).toBeTruthy();
    expect(within(level3).getAllByRole("button").length).toBeGreaterThan(1);

    // Navigate multi-level hierarchy: Recharge -> Voix (L3) -> Lignes Fixes (L4) -> Par TTCASH (L5) -> Detail (L6)
    fireEvent.click(screen.getByRole("button", { name: "Recharge" }));
    expect(within(level3).getByRole("button", { name: "Voix" })).toBeTruthy();
    fireEvent.click(within(level3).getByRole("button", { name: "Voix" }));
    await waitFor(() =>
      expect(fetchSource).toHaveBeenLastCalledWith(
        DEFAULT_MAPPING,
        [
          "voice_fixed_ttcash",
          "voice_fixed_voucher",
          "voice_mobile_ttcash",
          "data_evoucher",
          "data_sabba",
          "voice_mobile_voucher",
        ],
        DEEP_CANAL_HIERARCHY[1].children?.[0]?.channels,
      ),
    );

    const level4 = screen.getByRole("group", { name: "Niveau 4 — Lignes bénéficiaires" });
    expect(within(level4).getByRole("button", { name: "Lignes Fixes" })).toBeTruthy();
    fireEvent.click(within(level4).getByRole("button", { name: "Lignes Fixes" }));
    await waitFor(() =>
      expect(fetchSource).toHaveBeenLastCalledWith(
        DEFAULT_MAPPING,
        [
          "voice_fixed_ttcash",
          "voice_fixed_voucher",
          "voice_mobile_ttcash",
          "data_evoucher",
          "data_sabba",
          "voice_mobile_voucher",
        ],
        DEEP_CANAL_HIERARCHY[1].children?.[0]?.children?.[0]?.channels,
      ),
    );

    const level5 = screen.getByRole("group", { name: "Niveau 5 — Produits" });
    expect(within(level5).getByRole("button", { name: "Par TTCASH (etopup)" })).toBeTruthy();
    fireEvent.click(within(level5).getByRole("button", { name: "Par TTCASH (etopup)" }));
    await waitFor(() =>
      expect(fetchSource).toHaveBeenLastCalledWith(
        DEFAULT_MAPPING,
        [
          "voice_fixed_ttcash",
          "voice_fixed_voucher",
          "voice_mobile_ttcash",
          "data_evoucher",
          "data_sabba",
          "voice_mobile_voucher",
        ],
        DEEP_CANAL_HIERARCHY[1].children?.[0]?.children?.[0]?.children?.[0]?.channels,
      ),
    );

    const level6 = screen.getByRole("group", { name: "Niveau 6 — Canaux" });
    const detailButtons = within(level6).getAllByRole("button");
    expect(detailButtons.length).toBeGreaterThan(2);
    fireEvent.click(detailButtons[1]);
    await waitFor(() =>
      expect(fetchSource).toHaveBeenLastCalledWith(
        DEFAULT_MAPPING,
        [
          "voice_fixed_ttcash",
          "voice_fixed_voucher",
          "voice_mobile_ttcash",
          "data_evoucher",
          "data_sabba",
          "voice_mobile_voucher",
        ],
        [DEEP_CANAL_HIERARCHY[1].children?.[0]?.children?.[0]?.children?.[0]?.channels[0]],
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Voucher For Payment" }));
    expect(screen.queryByRole("group", { name: "Niveau 6 — Canaux" })).toBeNull();
    fireEvent.click(within(level3).getByRole("button", { name: /Rédemption/ }));
    await waitFor(() =>
      expect(fetchSource).toHaveBeenLastCalledWith(
        DEFAULT_MAPPING,
        ["voucher_for_payment"],
        DEEP_CANAL_HIERARCHY[2].children?.[1]?.channels,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Comptes Destination" }));
    await waitFor(() =>
      expect(fetchDestination).toHaveBeenLastCalledWith(
        DEFAULT_MAPPING,
        ["voucher_for_payment"],
        DEEP_CANAL_HIERARCHY[2].children?.[1]?.channels,
      ),
    );
    expect(
      screen.getByRole("button", { name: /Compte destination — Customer MSISDN/i }),
    ).toBeTruthy();

    for (const groupName of [
      "Bill Payment",
      "Recharge",
      "Voucher For Payment",
      "Credit Transfer",
      "Voucher For Recharge Management",
    ]) {
      fireEvent.click(within(level2).getByRole("button", { name: groupName }));
      expect(within(level3).getAllByRole("button").length).toBeGreaterThan(1);
    }
    await waitFor(() => expect(screen.queryByText("Chargement…")).toBeNull());
  }, 20000);
});
