import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const AUTH_STATE_PATH = ".playwright/auth.json";
const WEB_E2E_PROFILE = path.resolve(os.tmpdir(), "dn-e2e-web-profile");

/**
 * Playwright Configuration
 * E2E tests for complete user journeys across the Data Navigator application
 */

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A retry re-runs the isolated worker and its real auth setup. One retry
  // preserves transient-failure coverage without tripling slow failures in CI.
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
      name: "setup",
      testMatch: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      testIgnore: /.*\.setup\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: AUTH_STATE_PATH },
    },
  ],

  webServer: {
    command: "pnpm run next:dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      ...process.env,
      APP_USER_DATA: WEB_E2E_PROFILE,
      PLAYWRIGHT_TEST: "true",
      BETTER_AUTH_URL: "http://127.0.0.1:3000",
      BETTER_AUTH_TRUSTED_ORIGINS: "http://127.0.0.1:3000,http://localhost:3000",
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_SECRET.length >= 32
          ? process.env.BETTER_AUTH_SECRET
          : "playwright-e2e-better-auth-secret-32-characters-minimum-long",
    },
  },
});
