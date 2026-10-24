import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";

import SettingsScreen from "@/features/settings/screens/SettingsScreen";

/**
 * SettingsScreen is the preferences workspace (Appearance, Data, Performance,
 * Account, Notifications, Storage, Shortcuts, About). It is backed by the
 * browser-safe settings store and lazily mounts each tab's panel, so it renders
 * fully in Storybook. The `play` tests switch tabs and assert the lazy panels
 * resolve.
 */
const meta = {
  title: "Src/Features/Settings/Screens/SettingsScreen",
  component: SettingsScreen,
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    viewport: { defaultViewport: "desktop" },
  },
  decorators: [
    (Story) => (
      <div className="flex h-screen w-full bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SettingsScreen>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PerformanceTab: Story = {
  parameters: {
    nextjs: {
      navigation: {
        query: { tab: "performance" },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole("heading", { name: /Moteur DuckDB|Performance/i }),
    ).toBeVisible();
    await expect(await canvas.findByText(/prennent effet|take effect/i)).toBeInTheDocument();
  },
};

export const StorageTab: Story = {
  parameters: {
    nextjs: {
      navigation: {
        query: { tab: "storage" },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole("heading", { name: /Stockage de l'appareil|device storage/i }),
    ).toBeInTheDocument();
  },
};

export const AboutTab: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /À propos|about/i }));
    await expect(await canvas.findByText(/about datanavigator/i)).toBeInTheDocument();
  },
};
