import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";

import { type Dataset, useDataStore } from "@/core/stores/data-store";
import { ChatFilterBreadcrumbs } from "@/features/data-formulator/components/moudir-chat/chat-filter-breadcrumbs";
import {
  type ActiveFilter,
  useMoudirChatStore,
} from "@/features/data-formulator/store/moudir-chat-store";

const mockDataset: Dataset = {
  id: "ds_telecom",
  name: "telecom_transactions",
  tableName: "telecom_transactions",
  viewName: "v_telecom_transactions",
  source: "upload",
  format: "csv",
  rowCount: 24812,
  colCount: 4,
  sizeBytes: 4096,
  tags: [],
  description: "",
  createdAt: "2024-06-01T00:00:00.000Z",
  updatedAt: "2024-06-01T00:00:00.000Z",
  qualityScore: 100,
  columns: [
    { name: "canal", type: "string", nullCount: 0, distinctCount: 4, sample: ["USSD"] },
    { name: "montant", type: "number", nullCount: 0, distinctCount: 200, sample: [5000] },
    { name: "statut", type: "string", nullCount: 0, distinctCount: 2, sample: ["SUCCESS"] },
    { name: "region", type: "string", nullCount: 0, distinctCount: 10, sample: ["Littoral"] },
  ],
};

const singleFilter: ActiveFilter[] = [{ field: "canal", value: "USSD" }];

const multipleFilters: ActiveFilter[] = [
  { field: "canal", value: "USSD" },
  { field: "statut", value: "SUCCESS" },
  { field: "region", value: "Littoral" },
];

const removeFilterMock = fn();
const clearFiltersMock = fn();

function seedFilters(
  activeFilters: ActiveFilter[],
  removeFilter: ReturnType<typeof fn>,
  clearFilters: ReturnType<typeof fn>,
): void {
  removeFilter.mockClear();
  clearFilters.mockClear();
  useMoudirChatStore.setState({
    activeFilters,
    removeFilter,
    clearFilters,
  });
}

const meta = {
  title: "Src/Features/DataFormulator/Components/ChatFilterBreadcrumbs",
  component: ChatFilterBreadcrumbs,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
  },
  args: {
    showDataset: true,
  },
  decorators: [
    (Story) => {
      useDataStore.setState({
        datasets: [mockDataset],
        activeDatasetId: "ds_telecom",
      });
      return (
        <div className="w-full max-w-2xl mx-auto border border-border/40 rounded-lg overflow-hidden bg-background">
          <Story />
        </div>
      );
    },
  ],
} satisfies Meta<typeof ChatFilterBreadcrumbs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SingleFilter: Story = {
  decorators: [
    (Story) => {
      seedFilters(singleFilter, fn(), fn());
      return <Story />;
    },
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("telecom_transactions")).toBeInTheDocument();
    await expect(canvas.getByText("canal:")).toBeInTheDocument();
    await expect(canvas.getByText("USSD")).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: /Tout effacer/i })).not.toBeInTheDocument();
  },
};

export const MultipleFilters: Story = {
  decorators: [
    (Story) => {
      seedFilters(multipleFilters, fn(), fn());
      return <Story />;
    },
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("canal:")).toBeInTheDocument();
    await expect(canvas.getByText("statut:")).toBeInTheDocument();
    await expect(canvas.getByText("region:")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: /Tout effacer/i })).toBeInTheDocument();
  },
};

export const FilterRemoval: Story = {
  decorators: [
    (Story) => {
      seedFilters(multipleFilters, removeFilterMock, fn());
      return <Story />;
    },
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const removeCanalBtn = await canvas.findByRole("button", {
      name: /Supprimer le filtre canal/i,
    });
    await userEvent.click(removeCanalBtn);
    expect(removeFilterMock).toHaveBeenCalledWith("canal");
  },
};

export const ClearAllFilters: Story = {
  decorators: [
    (Story) => {
      seedFilters(multipleFilters, fn(), clearFiltersMock);
      return <Story />;
    },
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: /Tout effacer/i }));
    expect(clearFiltersMock).toHaveBeenCalled();
  },
};

export const WithoutDataset: Story = {
  args: {
    showDataset: false,
  },
  decorators: [
    (Story) => {
      seedFilters(multipleFilters, fn(), fn());
      return <Story />;
    },
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText("telecom_transactions")).not.toBeInTheDocument();
    await expect(await canvas.findByText("canal:")).toBeInTheDocument();
    await expect(canvas.getByText("statut:")).toBeInTheDocument();
  },
};
