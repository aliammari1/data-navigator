import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TimeTravelAppbarWidget } from "@/features/telecom/components/time-travel-appbar";

const hourly = Array.from({ length: 24 }, (_, hour) => ({
  hour,
  total: hour >= 8 && hour <= 20 ? 60 + ((hour * 13) % 71) : 12 + hour,
  success: hour >= 8 && hour <= 20 ? 54 + ((hour * 11) % 61) : 10 + hour,
  declined: 6,
  amount: 1500 + hour * 173,
}));

const meta = {
  title: "Src/Features/Telecom/Components/TimeTravelAppbarWidget",
  component: TimeTravelAppbarWidget,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-96 bg-background p-8">
        <div className="flex justify-end">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    hourly,
    totalTransactions: hourly.reduce((total, row) => total + row.total, 0),
    replayDate: "2026-04-30",
    replayDates: ["2026-04-28", "2026-04-30"],
    onReplayDateChange: () => {},
  },
} satisfies Meta<typeof TimeTravelAppbarWidget>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
