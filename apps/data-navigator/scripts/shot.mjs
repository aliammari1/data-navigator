// Screenshot the running app for visual UI iteration.
//
// Usage:
//   node scripts/shot.mjs [route] [outfile]
//   node scripts/shot.mjs /dashboard screenshots/home.png
//   node scripts/shot.mjs current screenshots/current.png   # whatever is on screen
//
// Strategy: prefer the real WebView2 on Windows via CDP (port 9222, enabled by
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222) so native
// IPC data is live. Falls back to headless Chromium against the Vite dev server
// (layout only — report data needs the native runtime).
// `chromium` is re-exported by @playwright/test (the installed devDependency);
// the standalone `playwright` package is not a direct dependency.
import { chromium } from "@playwright/test";

const route = process.argv[2] ?? "/dashboard";
const out = process.argv[3] ?? "screenshots/shot.png";
const CDP = "http://localhost:9222";
const VITE = "http://localhost:3000";

async function viaCDP() {
  const browser = await chromium.connectOverCDP(CDP);
  const ctx = browser.contexts()[0];
  if (!ctx) throw new Error("no CDP context");
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  if (route !== "current" && route.startsWith("/")) {
    const url = new URL(route, page.url() || NEXT).toString();
    await page.goto(url, { waitUntil: "networkidle", timeout: 15000 }).catch(() => {});
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: out });
  await browser.close(); // CDP: disconnects only, does not close the app
  return "webview2-cdp";
}

async function viaVite() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(VITE + (route === "current" ? "/dashboard" : route), {
    waitUntil: "networkidle",
    timeout: 20000,
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  return "vite-headless";
}

try {
  const mode = await viaCDP().catch(async (e) => {
    console.error("[shot] CDP failed (", e.message, ") — falling back to Vite dev");
    return viaVite();
  });
  console.log(`[shot] saved ${out} via ${mode}`);
} catch (e) {
  console.error("[shot] failed:", e.message);
  console.error("[shot] Is the app running? Start it with: pnpm run dev:app");
  process.exit(1);
}
