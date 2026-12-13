import { echarts } from "@dn/visualization";
import { describe, expect, it, vi } from "vitest";

describe("shared chart registrations", () => {
  it("initializes the additional formulator chart types", () => {
    const container = document.createElement("div");
    const chart = echarts.init(container, undefined, { renderer: "svg", width: 400, height: 300 });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      chart.setOption({ series: [{ type: "treemap", data: [{ name: "A", value: 1 }] }] });
      chart.setOption({ series: [{ type: "funnel", data: [{ name: "A", value: 1 }] }] }, true);
      chart.setOption(
        {
          radar: { indicator: [{ name: "A", max: 2 }] },
          series: [{ type: "radar", data: [{ value: [1] }] }],
        },
        true,
      );
      expect(errors).not.toHaveBeenCalled();
      expect(container.querySelector("svg")).not.toBeNull();
    } finally {
      errors.mockRestore();
      chart.dispose();
    }
  });
});
