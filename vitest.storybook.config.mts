import path from "node:path";
import { fileURLToPath } from "node:url";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const isCI = process.env.CI === "true" || process.env.CI === "1";

const storybookPlugins = await storybookTest({
  configDir: path.join(dirname, ".storybook"),
  storybookUrl: process.env.STORYBOOK_URL ?? "http://127.0.0.1:6006",
  disableAddonDocs: true,
  ...(isCI ? {} : { storybookScript: "pnpm run storybook:dev --no-open" }),
});

export default defineConfig({
  plugins: [...storybookPlugins],
  publicDir: path.join(dirname, "public"),
  resolve: {
    alias: {
      "@": path.join(dirname, "src"),
    },
  },
  worker: {
    format: "es",
    rollupOptions: {
      output: {
        intro: "const global = globalThis;",
      },
    },
  },
  test: {
    name: "storybook",
    testTimeout: 30_000,
    isolate: true,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [
        {
          browser: "chromium",
          viewport: { width: 1440, height: 900 },
        },
      ],
    },
  },
});
