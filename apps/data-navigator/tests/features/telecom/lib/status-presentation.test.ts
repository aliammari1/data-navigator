import { describe, expect, it } from "vitest";
import {
  getCancellationSegments,
  sumSpecStatusRows,
} from "@/features/telecom/lib/status-presentation";

describe("getCancellationSegments", () => {
  it("separates VFP business cancellations without repeating them in generic Annulation", () => {
    expect(
      getCancellationSegments({
        total: 20,
        refund: 6,
        annulationGeneration: 2,
        annulationRedemption: 3,
      }),
    ).toEqual([
      { key: "annulation", label: "Annulation", count: 1, percentage: 5 },
      {
        key: "annulationGeneration",
        label: "Annulation suite génération",
        count: 2,
        percentage: 10,
      },
      {
        key: "annulationRedemption",
        label: "Annulation suite Redemption",
        count: 3,
        percentage: 15,
      },
    ]);
  });

  it("preserves the generic cancellation row for products without the split", () => {
    expect(getCancellationSegments({ total: 10, refund: 2 })).toEqual([
      { key: "annulation", label: "Annulation", count: 2, percentage: 20 },
    ]);
  });
});

describe("sumSpecStatusRows", () => {
  it("totals both Voucher For Payment cancellation columns", () => {
    expect(
      sumSpecStatusRows([
        {
          canal: "Generation",
          réussie: 6,
          annulation: 2,
          annulationGeneration: 2,
          annulationRedemption: 0,
          instance: 1,
          échec: 0,
          total: 9,
        },
        {
          canal: "Redemption",
          réussie: 4,
          annulation: 3,
          annulationGeneration: 0,
          annulationRedemption: 3,
          instance: 0,
          échec: 0,
          total: 7,
        },
      ]),
    ).toEqual({
      réussie: 10,
      annulation: 5,
      annulationGeneration: 2,
      annulationRedemption: 3,
      instance: 1,
      échec: 0,
      total: 16,
    });
  });
});
