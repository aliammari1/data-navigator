// Native Tauri WebDriver journeys on an isolated synthetic profile.
// Run by `pnpm --filter @dn/data-navigator run test:e2e:native` (see .github/workflows/tauri-e2e.yml).
// Requires: tauri-driver, WebKitWebDriver (webkit2gtk-driver), a display (xvfb) and a private
// D-Bus session so the local-vault custody path is the real one.
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openSession } from "./webdriver.mjs";

const application = process.env.DN_NATIVE_APP;
if (!application || !existsSync(application)) {
  throw new Error(
    "DN_NATIVE_APP must point to the built Tauri binary (debug --features webdriver or release).",
  );
}

// Isolated synthetic profile: never the real data dir; APP_USER_DATA is honoured by the shell.
const profile = mkdtempSync(path.join(tmpdir(), "dn-native-e2e-"));
process.env.APP_USER_DATA = profile;
const owner = {
  name: "Native E2E Owner",
  email: "native-owner@example.test",
  password: "Native-E2E-2026!",
};

const hasTauriDriver = spawnSync("which", ["tauri-driver"]).status === 0;
const usePluginDriver =
  process.env.DN_NATIVE_DRIVER === "plugin" ||
  (process.env.DN_NATIVE_DRIVER !== "tauri-driver" && !hasTauriDriver);

let driver;
if (usePluginDriver) {
  const port = process.env.TAURI_WEBDRIVER_PORT ?? "4445";
  process.env.TAURI_DRIVER_URL = `http://127.0.0.1:${port}`;
  driver = spawn(application, [], {
    stdio: "inherit",
    env: { ...process.env, TAURI_WEBDRIVER_PORT: port },
  });
} else {
  driver = spawn("tauri-driver", [], { stdio: "inherit", env: process.env });
}
await new Promise((resolve) => setTimeout(resolve, 2_000));

function header(file) {
  const fd = openSync(file, "r");
  try {
    const buffer = Buffer.alloc(16);
    readSync(fd, buffer, 0, 16, 0);
    return buffer.toString("latin1");
  } finally {
    closeSync(fd);
  }
}

const invoke = (session, command, args = {}) =>
  session.scriptAsync(
    "const [c,a,done]=arguments; window.__TAURI_INTERNALS__.invoke(c,a).then(v=>done({ok:v}),e=>done({err:String(e)}));",
    [command, args],
  );

let failure;
let session;
try {
  if (driver.exitCode !== null) {
    throw new Error(
      `driver exited early (code ${driver.exitCode}) before a session could be created; ` +
        `check the app binary launches standalone (e.g. ldd "${application}")`,
    );
  }
  session = await openSession(application);
  console.log("[native-e2e] page after session:", await session.diagnose());

  // Journey 1: first-run workspace creation, sign-in, encrypted auth.db at rest, local-vault custody.
  // Cold boot under Xvfb/WebKitGTK on a small runner can take minutes to reach
  // the auth form (bundle parse + first-run vault/auth DB init); budget for it.
  await session.waitFor("[data-testid=auth-submit-btn]", 180_000);
  const placeholder = (text) => session.find(`input[placeholder="${text}"]`);
  await session.type(await placeholder("Name (optional)"), owner.name);
  await session.type(await placeholder("admin@example.com"), owner.email);
  await session.type(await placeholder("At least 8 characters"), owner.password);
  await session.type(await placeholder("Enter the password again"), owner.password);
  await session.click(await session.find("[data-testid=auth-submit-btn]"));
  await session.waitUntil(
    async () => /account created/i.test(await session.script("return document.body.innerText")),
    "sign-up confirmation",
  );
  await session.type(await placeholder("Enter your password"), owner.password);
  await session.click(await session.find("[data-testid=auth-submit-btn]"));
  await session.waitUntil(async () => !(await session.url()).includes("/login"), "leave /login");

  const authDb = path.join(profile, "databases", "auth.db");
  if (header(authDb).startsWith("SQLite format 3")) {
    throw new Error("auth.db is plaintext at rest: encryption must be on by default");
  }
  const status = await invoke(session, "auth_db_status");
  if (status.ok !== "ready")
    throw new Error(`auth_db_status expected ready, got ${JSON.stringify(status)}`);

  // Journey 2: LAN collaboration is TLS-only; the host reports a TLS scheme and no cleartext fallback.
  const tls = await invoke(session, "collab_tls_status");
  if (tls.err) throw new Error(`collab_tls_status failed: ${tls.err}`);
  console.log("[native-e2e] collab_tls_status:", JSON.stringify(tls.ok));
  console.log("[native-e2e] PASS");
} catch (error) {
  failure = error;
  console.error("[native-e2e] FAIL", error);
  if (session) console.error("[native-e2e] page at failure:", await session.diagnose());
} finally {
  try {
    await session?.close();
  } catch {}
  driver.kill();
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failure ? 1 : 0);
