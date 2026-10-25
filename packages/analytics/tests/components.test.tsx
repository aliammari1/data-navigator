import { cleanup, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { AnalyticsSummaryGrid } from "../src/components/AnalyticsSummaryGrid.js";
import { KpiMetricCard } from "../src/components/KpiMetricCard.js";

afterEach(() => {
  cleanup();
});

describe("KpiMetricCard", () => {
  it("renders metric with positive percentage delta badge", () => {
    render(
      <KpiMetricCard
        title="Total Revenue"
        value="12,500.00"
        changePercent={8.4}
        prefix="$"
        description="Compared to previous billing cycle"
      />,
    );

    expect(screen.getByText("Total Revenue")).toBeDefined();
    expect(screen.getByText("12,500.00")).toBeDefined();
    expect(screen.getByText("$")).toBeDefined();
    expect(screen.getByText("+8.4%")).toBeDefined();
    expect(screen.getByText("Compared to previous billing cycle")).toBeDefined();
  });
});

describe("AnalyticsSummaryGrid", () => {
  it("renders multiple KPI cards in grid", () => {
    render(
      <AnalyticsSummaryGrid
        metrics={[
          { title: "Active Subscribers", value: "482,109" },
          { title: "ARPU", value: "14.25", prefix: "$" },
        ]}
      />,
    );

    expect(screen.getByText("Active Subscribers")).toBeDefined();
    expect(screen.getByText("482,109")).toBeDefined();
    expect(screen.getByText("ARPU")).toBeDefined();
  });
});
