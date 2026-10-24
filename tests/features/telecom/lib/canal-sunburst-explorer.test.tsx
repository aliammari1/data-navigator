import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CanalSunburstExplorer } from "@/features/telecom/components/canal-sunburst-explorer";
import { ALL_CANAL_CHANNELS, VFP_STATUS_CHANNELS } from "@/features/telecom/lib/canal-hierarchy";

vi.mock("echarts-for-react/lib/core", () => ({ default: () => null }));

describe("CanalSunburstExplorer", () => {
  it("shows both Voucher For Payment cancellation categories in status cards", async () => {
    render(
      <CanalSunburstExplorer
        dateFrom="2024-01-01"
        dateTo="2024-01-31"
        fetchSpecCanalStatusMatrix={async () =>
          ALL_CANAL_CHANNELS.map((channel) => ({
            canal: channel.name,
            réussie: 0,
            annulation: VFP_STATUS_CHANNELS.includes(channel) ? 1 : 0,
            annulationGeneration: channel === VFP_STATUS_CHANNELS[1] ? 1 : 0,
            annulationRedemption: channel === VFP_STATUS_CHANNELS[3] ? 1 : 0,
            instance: 0,
            échec: 0,
            total: VFP_STATUS_CHANNELS.includes(channel) ? 1 : 0,
          }))
        }
      />,
    );

    expect(await screen.findByText("Annulation suite génération")).toBeInTheDocument();
    expect(screen.getByText("Annulation suite Redemption")).toBeInTheDocument();
  });

  it("shows a query failure instead of an empty-data claim", async () => {
    render(
      <CanalSunburstExplorer
        dateFrom="2024-01-01"
        dateTo="2024-01-31"
        fetchSpecCanalStatusMatrix={async () => {
          throw new Error("DuckDB unavailable");
        }}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de charger les canaux");
    expect(screen.queryByText("Aucune donnée sur cette période.")).not.toBeInTheDocument();
  });
});
