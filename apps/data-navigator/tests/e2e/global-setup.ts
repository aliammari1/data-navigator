import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FullConfig } from "@playwright/test";

const WEB_E2E_PROFILE = path.resolve(os.tmpdir(), "dn-e2e-web-profile");

/**
 * Browser E2E must start from a deterministic public-shell state.
 *
 * The browser shell has no auth backend; deleting the dedicated profile keeps
 * browser E2E out of the generic .data/ directory so local artifacts cannot
 * put the public login boundary into an unexpected state.
 */
async function prewarmRoutes(baseURL = "http://127.0.0.1:3000"): Promise<void> {
  const routes = ["/login", "/dashboard"];
  await Promise.allSettled(routes.map((route) => fetch(new URL(route, baseURL))));
}

export default async function globalSetup(_config: FullConfig): Promise<void> {
  rmSync(WEB_E2E_PROFILE, { recursive: true, force: true });
  await prewarmRoutes();
}
