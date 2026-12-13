import type { ChartPart } from "@dn/ai-assistant/client";
import { ChatChartArtifact } from "@dn/ai-assistant/components";
import { PinnedChartWidget } from "@dn/telecom/ui/widgets/pinned-chart-widget";
import { useWidgetRegistry } from "@dn/visualization/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type ReactEChartsCore from "echarts-for-react/lib/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { useDesktopStore } from "@/core/stores/desktop-store";

installMoudirChatHost();

const mocks = vi.hoisted(() => ({ query: vi.fn(), dataset: null as null | object, filters: [] }));

vi.mock("@dn/visualization/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dn/visualization/ui")>()),
  EChart: ({ option }: { option: object }) => (
    <output data-testid="pinned-chart">{JSON.stringify(option)}</output>
  ),
}));
vi.mock("echarts-for-react/lib/core", () => ({
  default: ({ option }: Pick<React.ComponentProps<typeof ReactEChartsCore>, "option">) => (
    <output data-testid="chart">{JSON.stringify(option)}</output>
  ),
}));
vi.mock("@/core/stores/data-store", () => ({
  useActiveDatasetId: () => "dataset",
  useDatasets: () => (mocks.dataset ? [mocks.dataset] : []),
  useDataStore: (selector: (state: object) => object) =>
    selector({ datasets: mocks.dataset ? [mocks.dataset] : [], activeDatasetId: "dataset" }),
}));
vi.mock("@dn/ai-assistant/client", () => ({
  useMoudirChatStore: (selector: (state: object) => object) =>
    selector({ activeFilters: mocks.filters, openCanvas: vi.fn(), addFilter: vi.fn() }),
}));
vi.mock("@/adapters/duckdb/duckdb", () => ({ runReadOnlyQuery: mocks.query }));

const part: ChartPart = {
  kind: "chart",
  chartType: "bar",
  x: "channel",
  y: "sales",
  aggregate: "sum",
  title: "Sales by channel",
  datasetId: null,
};

describe("chat chart artifacts", () => {
  beforeEach(() => {
    useWidgetRegistry.setState({ widgets: [] });
    useDesktopStore.setState({ widgets: [] });
    useDashboardHistoryStore.setState({ entries: [], undoneIds: [] });
    mocks.dataset = null;
    mocks.query.mockReset();
  });

  it("pins a visible desktop snapshot and unpins it without creating duplicates", async () => {
    render(<ChatChartArtifact part={{ ...part, rows: [{ channel: "A", sales: 3 }] }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Épingler" }));
    const widget = useWidgetRegistry.getState().widgets[0];
    expect(
      useDesktopStore.getState().widgets.map((item) => [item.type, item.config.formulatorWidgetId]),
    ).toEqual([["pinned-chart", widget.id]]);
    const desktop = render(<PinnedChartWidget config={{ formulatorWidgetId: widget.id }} />);
    expect(await screen.findByTestId("pinned-chart")).toHaveTextContent('"value":3');
    desktop.unmount();
    fireEvent.click(screen.getByRole("button", { name: "Désépingler" }));
    expect(useDesktopStore.getState().widgets).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Épingler" }));
    expect([
      useWidgetRegistry.getState().widgets.length,
      useDesktopStore.getState().widgets.length,
    ]).toEqual([1, 1]);
  });

  it("lets users change presentation and ranking, inspect data, and pin their edited chart", async () => {
    render(
      <ChatChartArtifact
        part={{
          ...part,
          rows: [
            { channel: "A", sales: 3 },
            { channel: "B", sales: 8 },
          ],
        }}
      />,
    );
    await screen.findByTestId("chart");
    fireEvent.click(screen.getByText("Personnaliser le Graphique"));
    fireEvent.change(screen.getByLabelText("Présentation"), {
      target: { value: "horizontal-bar" },
    });
    fireEvent.change(screen.getByLabelText("Classement"), { target: { value: "desc" } });
    fireEvent.change(screen.getByLabelText("Nombre de Résultats"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Données" }));
    expect(screen.getByRole("table")).toHaveTextContent("B8A3");
    fireEvent.click(screen.getByRole("button", { name: "Épingler" }));
    const widget = useWidgetRegistry.getState().widgets[0];
    expect([
      widget.chartSpec.type,
      widget.chartSpec.limit,
      widget.result?.data.map((row) => row.x_val),
    ]).toEqual(["horizontal-bar", 5, ["B", "A"]]);
  });

  it("sorts and limits inline values before rendering", async () => {
    render(
      <ChatChartArtifact
        part={{
          ...part,
          sort: "desc",
          limit: 2,
          rows: [
            { channel: "A", sales: 3 },
            { channel: "B", sales: 8 },
            { channel: "C", sales: 5 },
          ],
        }}
      />,
    );
    const option = JSON.parse((await screen.findByTestId("chart")).textContent ?? "{}");
    expect([
      option.xAxis.data,
      option.series[0].data.map((point: { value: number }) => point.value),
    ]).toEqual([
      ["B", "C"],
      [8, 5],
    ]);
  });

  it("shows an error instead of turning invalid values into zero", async () => {
    render(<ChatChartArtifact part={{ ...part, rows: [{ channel: "A", sales: "invalid" }] }} />);
    expect(
      await screen.findByText("Les valeurs du graphique doivent être numériques."),
    ).toBeInTheDocument();
  });

  it("applies requested sort and limit to the dataset query", async () => {
    mocks.dataset = {
      id: "dataset",
      viewName: "sales_view",
      columns: [{ name: "channel" }, { name: "sales" }],
    };
    mocks.query.mockResolvedValue([{ x_val: "B", y_val: 8 }]);
    render(<ChatChartArtifact part={{ ...part, sort: "desc", limit: 5 }} />);
    await waitFor(() =>
      expect(mocks.query).toHaveBeenCalledWith(
        'SELECT "channel" as x_val, SUM(TRY_CAST("sales" AS DOUBLE)) as y_val FROM "sales_view" GROUP BY "channel" ORDER BY y_val DESC LIMIT 5',
      ),
    );
    expect(await screen.findByTestId("chart")).toBeInTheDocument();
  });
});
