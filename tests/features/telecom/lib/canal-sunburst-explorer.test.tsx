import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CanalSunburstExplorer } from "@/features/telecom/components/canal-sunburst-explorer";

describe("CanalSunburstExplorer", () => {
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
