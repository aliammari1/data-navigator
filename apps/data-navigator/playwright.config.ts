import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const WEB_E2E_PROFILE = path.resolve(os.tmpdir(), "dn-e2e-web-profile");

/**
 * Browser E2E for the public Vite shell only: login boundary and route guard.
 * Authenticated journeys live in the native Tauri WebDriver suite
 * (`tests/e2e-native`), because the desktop shell owns authentication.
 */

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry preserves transient-failure coverage without tripling slow failures in CI.
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      testMatch: /auth(?:-journey)?\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: {
    command: "pnpm run vite:dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      ...process.env,
      APP_USER_DATA: WEB_E2E_PROFILE,
      PLAYWRIGHT_TEST: "true",
    },
  },
});
