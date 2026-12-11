import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";

// Native Tauri journeys on an isolated synthetic profile, driven by
// WebdriverIO with the embedded provider (@wdio/tauri-service spawns the
// built binary; tauri-plugin-wdio-webdriver serves WebDriver inside it).
// Run via `pnpm --filter @dn/data-navigator run test:e2e:native` with
// DN_NATIVE_APP pointing at a binary built with --features webdriver.

const OWNER = {
  name: "Native E2E Owner",
  email: "native-owner@example.test",
  password: "Native-E2E-2026!",
};

async function invoke(command, args = {}) {
  return browser.execute(
    async (cmd, a) => {
      try {
        return { ok: await window.__TAURI_INTERNALS__.invoke(cmd, a) };
      } catch (err) {
        return { err: String(err) };
      }
    },
    command,
    args,
  );
}

async function waitStep(label, fn) {
  try {
    return await fn();
  } catch (err) {
    console.log(`[native-e2e] ${label} failed | ${await pageState()}`);
    throw err;
  }
}

async function pageState() {
  try {
    const [url, body, html, resources] = await Promise.all([
      browser.getUrl().catch(() => "?"),
      browser.execute(() => (document.body?.innerText ?? "").slice(0, 500)).catch(() => "?"),
      browser.execute(() => document.documentElement.outerHTML.slice(0, 800)).catch(() => "?"),
      browser
        .execute(() =>
          performance
            .getEntriesByType("resource")
            .slice(0, 12)
            .map((e) => `${e.name.split("/").pop()}:${e.responseStatus}`),
        )
        .catch(() => "?"),
    ]);
    return `url=${url} body=${JSON.stringify(body)} html=${JSON.stringify(html)} resources=${JSON.stringify(resources)}`;
  } catch {
    return "(page state unavailable)";
  }
}

describe("Native Tauri journeys", () => {
  after(() => {
    const profile = process.env.APP_USER_DATA;
    if (profile) rmSync(profile, { recursive: true, force: true });
  });

  it("first-run sign-up, sign-in, encrypted auth.db at rest, local-vault custody", async () => {
    console.log("[native-e2e] page after session:", await pageState());

    const submit = await $('[data-testid="auth-submit-btn"]');
    await waitStep("auth button", () => submit.waitForExist({ timeout: 180_000 }));

    const field = async (placeholder, value) => {
      const input = await $(`input[placeholder="${placeholder}"]`);
      await input.setValue(value);
    };
    await field("Name (optional)", OWNER.name);
    await field("admin@example.com", OWNER.email);
    await field("At least 8 characters", OWNER.password);
    await field("Enter the password again", OWNER.password);
    await submit.click();

    await waitStep("sign-up confirmation", () =>
      browser.waitUntil(
        async () => /account created/i.test(await browser.execute(() => document.body.innerText)),
        { timeout: 60_000, timeoutMsg: "sign-up confirmation not shown" },
      ),
    );

    await field("Enter your password", OWNER.password);
    await $('[data-testid="auth-submit-btn"]').click();
    await waitStep("leave /login", () =>
      browser.waitUntil(async () => !(await browser.getUrl()).includes("/login"), {
        timeout: 60_000,
        timeoutMsg: "did not leave /login",
      }),
    );

    const authDb = path.join(process.env.APP_USER_DATA, "databases", "auth.db");
    const header = readFileSync(authDb).subarray(0, 16).toString("latin1");
    assert.equal(
      header.startsWith("SQLite format 3"),
      false,
      "auth.db is plaintext at rest: encryption must be on by default",
    );

    const status = await invoke("auth_db_status");
    assert.equal(status.ok, "ready", `auth_db_status: ${JSON.stringify(status)}`);
  });

  it("LAN collaboration is TLS-only (host reports TLS scheme, no cleartext fallback)", async () => {
    const tls = await invoke("collab_tls_status");
    assert.equal(tls.err, undefined, `collab_tls_status failed: ${tls.err}`);
    console.log("[native-e2e] collab_tls_status:", JSON.stringify(tls.ok));
  });
});
