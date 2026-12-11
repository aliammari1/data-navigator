import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const configDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(configDir, "../..");

// Isolated synthetic profile per run — never the developer's real data dir.
// The Tauri shell honours APP_USER_DATA; the spec reads it back to locate
// the generated auth.db. The launcher loads this config first and workers
// inherit DN_E2E_PROFILE from it, so both sides agree on ONE profile dir
// (creating it unconditionally here would mint a second dir in the worker).
const profileDir = process.env.DN_E2E_PROFILE ?? mkdtempSync(path.join(tmpdir(), "dn-native-e2e-"));
process.env.DN_E2E_PROFILE = profileDir;
process.env.APP_USER_DATA = profileDir;

const appBinaryPath =
  process.env.DN_NATIVE_APP ?? path.join(appRoot, "src-tauri/target/release/data-navigator");

export const config = {
  runner: "local",
  specs: ["./native-journeys.spec.mjs"],
  maxInstances: 1,
  capabilities: [{ browserName: "tauri" }],
  services: [
    [
      "tauri",
      {
        appBinaryPath,
        // Embedded WebDriver server (tauri-plugin-wdio-webdriver, feature
        // "webdriver"): no tauri-driver / WebKitWebDriver needed on any OS.
        driverProvider: "embedded",
        env: { APP_USER_DATA: profileDir },
      },
    ],
  ],
  framework: "mocha",
  reporters: ["spec"],
  mochaOpts: { timeout: 240_000 },
  // Cold boot under Xvfb/WebKitGTK on a small runner can take minutes to
  // reach the auth form (bundle parse + first-run vault/auth DB init).
  waitforTimeout: 180_000,
  connectionRetryTimeout: 180_000,
};
