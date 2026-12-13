/**
 * Live conformance check of the Tauri LAN hub (src-tauri/src/collab_hub.rs) against the
 * Hocuspocus oracle `scripts/lan-server.mjs`, using the renderer's real `HocuspocusProvider`.
 *
 * Both hubs are started on loopback in throwaway temp directories with synthetic codes and driven
 * through the same scenarios; every outcome must match between hubs AND satisfy the expectation
 * below (missing/invalid credentials rejected, read-only enforced, role stamping, authorized sync,
 * reconnect, restart persistence). The Rust-only scenarios (unauthenticated raw socket, 40-failure
 * lockout) have no oracle counterpart and are checked against fixed expectations.
 *
 * Run: pnpm --filter @dn/data-navigator run test:native:collab-hub
 * Needs: cargo toolchain (DuckDB is statically bundled via the default
 * bundled-duckdb feature, so no libduckdb.so lookup is required).
 */

import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import nodeHttp from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HocuspocusProvider } from "@hocuspocus/provider";
import WebSocket from "ws";
import * as Y from "yjs";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tauriDir = path.join(appDir, "src-tauri");
const PAIR = "482913";
const GUEST = "770155";
const ROOM = "conformance";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildTauriHubHarness() {
  const output = execFileSync("cargo", ["test", "--lib", "--no-run", "--message-format=json"], {
    cwd: tauriDir,
    encoding: "utf8",
    env: { ...process.env },
    maxBuffer: 1 << 28,
  });
  const artifact = output
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .find(
      (message) =>
        message.reason === "compiler-artifact" &&
        message.profile?.test &&
        message.target.name === "data_navigator_lib" &&
        message.executable,
    );
  if (!artifact) throw new Error("could not locate the Tauri lib test executable");
  const libraryDirs = [];
  const targetDir = process.env.CARGO_TARGET_DIR ?? path.join(tauriDir, "target");
  const walk = (dir) => {
    for (const entry of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "libduckdb.so") libraryDirs.push(dir);
    }
  };
  walk(path.join(targetDir, "debug", "build"));
  return { executable: artifact.executable, libraryDirs };
}

function startHub(kind, port, dir, tauri, { secure = false } = {}) {
  const hub = { kind, port, dir };
  if (kind === "oracle") {
    hub.child = spawn(process.execPath, ["scripts/lan-server.mjs"], {
      cwd: appDir,
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: String(port),
        PAIRING_CODE: PAIR,
        GUEST_CODE: GUEST,
        DB_PATH: path.join(dir, "oracle.sqlite"),
        LAN_INBOX_DIR: path.join(dir, "inbox"),
      },
      stdio: ["ignore", "pipe", "ignore"],
    });
    return new Promise((resolve) =>
      hub.child.stdout.on("data", (chunk) => String(chunk).includes("bound:") && resolve(hub)),
    );
  }
  fs.rmSync(path.join(dir, "stop"), { force: true });
  hub.child = spawn(
    tauri.executable,
    ["--ignored", "--exact", "collab::tests::serve_hub_for_probe", "--nocapture"],
    {
      env: {
        ...process.env,
        LD_LIBRARY_PATH: [...tauri.libraryDirs, process.env.LD_LIBRARY_PATH ?? ""].join(":"),
        DN_PROBE_DIR: dir,
        DN_PROBE_PORT: String(port),
        DN_PROBE_CODE: PAIR,
        DN_PROBE_GUEST: GUEST,
        // Protocol scenarios run over cleartext through the debug-only hatch; the TLS scenario
        // starts the hub without it, exactly as a release build always runs.
        ...(secure ? { DN_COLLAB_ALLOW_INSECURE_WS: "" } : { DN_COLLAB_ALLOW_INSECURE_WS: "1" }),
      },
      stdio: "ignore",
    },
  );
  return sleep(1500).then(() => hub);
}

async function stopHub(hub) {
  const exited = new Promise((resolve) => hub.child.on("exit", resolve));
  if (hub.kind === "oracle") hub.child.kill("SIGTERM");
  else fs.writeFileSync(path.join(hub.dir, "stop"), "");
  await exited;
}

function connect(hub, { code, role = "editor", name = "peer", token }) {
  const doc = new Y.Doc();
  const events = { scope: null, failed: null, statuses: [] };
  const provider = new HocuspocusProvider({
    url: `ws://127.0.0.1:${hub.port}`,
    name: ROOM,
    document: doc,
    WebSocketPolyfill: WebSocket,
    token: token ?? JSON.stringify({ code, peerId: name, peerName: name, role }),
    onStatus: ({ status }) => events.statuses.push(status),
    onAuthenticated: ({ scope }) => {
      events.scope = scope;
    },
    onAuthenticationFailed: ({ reason }) => {
      events.failed = reason;
    },
  });
  return { provider, doc, events };
}

async function waitFor(predicate, ms = 3000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (predicate()) return true;
    await sleep(50);
  }
  return false;
}

async function settle(client) {
  await waitFor(
    () => client.events.failed || (client.events.scope && client.provider.isSynced),
    3000,
  );
  return {
    scope: client.events.scope,
    failed: client.events.failed,
    synced: client.provider.isSynced,
  };
}

/** HTTP sidecar contract (`/lan/status|audit|files`), compared as status codes and key sets. */
async function probeSidecar(port) {
  const base = `http://127.0.0.1:${port}`;
  const call = async (route, init = {}) => {
    const res = await fetch(`${base}${route}`, init);
    const text = await res.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {}
    return { res, body };
  };
  const upload = (code) =>
    call("/lan/files", {
      method: "POST",
      headers: {
        "x-pairing-code": code,
        "x-file-name": "../probe note.txt",
        "x-peer-name": "probe",
      },
      body: "synthetic payload",
    });
  const status = await call("/lan/status");
  const auditAnonymous = await call("/lan/audit");
  const filesAnonymous = await call("/lan/files");
  const guestUpload = await upload(GUEST);
  const wrongUpload = await upload("000000");
  const okUpload = await upload(PAIR);
  const listing = await call("/lan/files", { headers: { "x-pairing-code": PAIR } });
  const audit = await call("/lan/audit", { headers: { "x-pairing-code": PAIR } });
  const text = JSON.stringify([status.body, audit.body]);
  return {
    statusCode: status.res.status,
    statusKeys: Object.keys(status.body ?? {}).includes("ok") ? "has-ok" : "no-ok",
    statusLeaksCodes: text.includes(PAIR) || text.includes(GUEST),
    auditAnonymous: auditAnonymous.res.status,
    filesAnonymous: filesAnonymous.res.status,
    guestUpload: guestUpload.res.status,
    wrongUpload: wrongUpload.res.status,
    okUpload: okUpload.res.status,
    uploadCorsOpen: okUpload.res.headers.get("access-control-allow-origin"),
    listedAfterUpload: (listing.body?.files ?? []).length,
    auditCode: audit.res.status,
  };
}

const HOST_SECRET = "s".repeat(32);

function signJwt(typ, aud, payload, secret) {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = {
    iss: "data-navigator",
    aud,
    jti: crypto.randomUUID(),
    iat: Date.now(),
    exp: Date.now() + 3_600_000,
    ...payload,
  };
  const input = `${b64({ alg: "HS256", typ })}.${b64(body)}`;
  return `${input}.${crypto.createHmac("sha256", secret).update(input).digest("base64url")}`;
}

/** Host-approved invite flow (HEAD Next routes) against the Rust hub; the oracle has no equivalent. */
async function probeGuestJoin(port) {
  const base = `http://127.0.0.1:${port}`;
  const json = async (route, init = {}) => {
    const res = await fetch(`${base}${route}`, init);
    return { status: res.status, body: await res.json().catch(() => null), res };
  };
  const moderator = { "x-host-secret": HOST_SECRET, "content-type": "application/json" };
  const invite = signJwt(
    "dn-invite",
    "guest-invite",
    { sub: "host", room: "probe", defaultRole: "editor" },
    HOST_SECRET,
  );
  const join = (token, code) =>
    fetch(`${base}/guest/join`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token, name: "Guest One", pairingCode: code }),
    });
  const forged = signJwt(
    "dn-invite",
    "guest-invite",
    { room: "x", defaultRole: "editor", pairingCode: PAIR },
    "wrong-secret",
  );
  const out = {
    forgedInvite: (await join(forged, PAIR)).status,
    wrongCode: (await join(invite, "000000")).status,
  };
  const joined = await join(invite, PAIR);
  const id = new URL(joined.headers.get("location"), base).searchParams.get("id");
  out.joinRedirect = joined.status;
  out.inviteReused = (await join(invite, PAIR)).status;
  out.pendingAsGuest = (
    await json("/api/guest/pending", { headers: { "x-host-secret": PAIR } })
  ).status;
  out.pendingAsHost = (
    await json("/api/guest/pending", { headers: moderator })
  ).body?.guests?.length;
  out.statusBeforeApproval = (await json(`/api/guest/status?id=${id}`)).body?.status;
  out.acceptBeforeApproval = (
    await json("/api/guest/accept", {
      method: "POST",
      headers: moderator,
      body: JSON.stringify({ pendingId: id }),
    })
  ).status;
  const approve = (permissions) =>
    json("/api/guest/approve", {
      method: "POST",
      headers: moderator,
      body: JSON.stringify({ id, role: "reviewer", permissions }),
    });
  out.approveWithoutViewReports = (await approve(["exportData"])).status;
  out.approveAsGuest = (
    await json("/api/guest/approve", {
      method: "POST",
      headers: { "x-host-secret": PAIR, "content-type": "application/json" },
      body: JSON.stringify({ id, role: "viewer", permissions: ["viewReports"] }),
    })
  ).status;
  out.approve = (await approve(["viewReports", "exportData"])).body?.role;
  out.approveTwice = (await approve(["viewReports"])).status;
  out.statusAfterApproval = (await json(`/api/guest/status?id=${id}`)).body?.approvedRole;
  const accepted = await json("/api/guest/accept", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pendingId: id }),
  });
  out.accept = {
    status: accepted.status,
    role: accepted.body?.role,
    room: accepted.body?.room,
    pairingCodeReturned:
      JSON.stringify(accepted.body).includes(PAIR) ||
      Buffer.from(String(accepted.body?.sessionToken).split(".")[1] ?? "", "base64url")
        .toString()
        .includes(PAIR),
    hasSessionToken: typeof accepted.body?.sessionToken === "string",
    cookieSet: (accepted.res.headers.get("set-cookie") ?? "").startsWith("dn_guest_session="),
  };
  const second = await join(
    signJwt(
      "dn-invite",
      "guest-invite",
      { room: "telecom-default", defaultRole: "viewer", pairingCode: PAIR },
      HOST_SECRET,
    ),
    PAIR,
  );
  const id2 = new URL(second.headers.get("location"), base).searchParams.get("id");
  await json("/api/guest/deny", {
    method: "POST",
    headers: moderator,
    body: JSON.stringify({ id: id2 }),
  });
  out.denied = (await json(`/api/guest/status?id=${id2}`)).body?.status;

  // Credentials: the approved reviewer's session token, claimed as editor, must stay read-only.
  const guestHub = { port };
  const reviewerToken = accepted.body?.sessionToken;
  const as = async (code, role) => {
    const client = connect(guestHub, { code, role, name: "guest" });
    const result = await settle(client);
    client.provider.destroy();
    return { scope: result.scope, failed: result.failed };
  };
  out.reviewerClaimsEditor = await as(reviewerToken, "editor");
  out.reviewerClaimsHost = await as(reviewerToken, "host");
  out.forgedSession = await as(
    signJwt(
      "dn-session",
      "guest-session",
      { room: "probe", role: "editor", permissions: ["viewReports"] },
      "wrong-secret",
    ),
    "editor",
  );
  out.expiredSession = await as(
    signJwt(
      "dn-session",
      "guest-session",
      { room: "probe", role: "editor", permissions: ["viewReports"], exp: Date.now() - 1000 },
      HOST_SECRET,
    ),
    "editor",
  );
  out.foreignRoomSession = await as(
    signJwt(
      "dn-session",
      "guest-session",
      { room: "elsewhere", role: "editor", permissions: ["viewReports"] },
      HOST_SECRET,
    ),
    "editor",
  );
  out.inviteAsSession = await as(invite, "editor");
  // Host-only routes reject the guest credential, the pairing code and the guest code.
  const asModerator = async (credential) =>
    (await json("/api/guest/pending", { headers: { "x-host-secret": credential } })).status;
  out.moderationWithSession = await asModerator(reviewerToken);
  out.moderationWithGuestCode = await asModerator(GUEST);
  const sidecarAudit = (credential) =>
    fetch(`${base}/lan/audit`, { headers: { "x-pairing-code": credential } }).then((r) => r.status);
  out.auditWithSession = await sidecarAudit(reviewerToken);
  const upload = (credential) =>
    fetch(`${base}/lan/files`, {
      method: "POST",
      headers: { "x-pairing-code": credential, "x-file-name": "guest.txt" },
      body: "x",
    }).then((r) => r.status);
  out.uploadReviewerWithoutPermission = await upload(reviewerToken);

  // An editor approved with uploadData may write and upload; the same token cannot moderate.
  const third = await join(
    signJwt("dn-invite", "guest-invite", { room: "probe", defaultRole: "editor" }, HOST_SECRET),
    PAIR,
  );
  const id3 = new URL(third.headers.get("location"), base).searchParams.get("id");
  const approvedEditor = await json("/api/guest/approve", {
    method: "POST",
    headers: moderator,
    body: JSON.stringify({ id: id3, role: "editor", permissions: ["viewReports", "uploadData"] }),
  });
  const editorToken = (
    await json("/api/guest/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pendingId: id3 }),
    })
  ).body?.sessionToken;
  out.editorSession = await as(editorToken, "editor");
  out.editorUpload = await upload(editorToken);
  out.editorModeration = await asModerator(editorToken);

  // Revocation: an open authenticated connection is closed, the token cannot reconnect or upload,
  // and other guests' sessions are unaffected.
  const live = connect(guestHub, { code: editorToken, role: "editor", name: "live" });
  const liveBefore = await settle(live);
  const statusesBefore = live.events.statuses.length;
  await json("/api/guest/revoke", {
    method: "POST",
    headers: moderator,
    body: JSON.stringify({ sub: approvedEditor.body?.sub }),
  });
  const closed = await waitFor(() =>
    live.events.statuses.slice(statusesBefore).includes("disconnected"),
  );
  const reconnectDenied = await waitFor(() => live.events.failed === "permission-denied");
  live.provider.destroy();
  out.revocation = {
    scopeBefore: liveBefore.scope,
    openConnectionClosed: closed,
    reconnectDenied,
    freshConnection: await as(editorToken, "editor"),
    upload: await upload(editorToken),
    otherGuestStillWorks: (await as(reviewerToken, "viewer")).scope,
  };

  // Browser guests: only the allow-listed pages and static assets are served, pages that need a
  // session reject missing, forged and revoked cookies, and nothing else exists for them.
  const rawGet = (rawPath, cookie) =>
    new Promise((resolve) => {
      const req = nodeHttp.request(
        { host: "127.0.0.1", port, path: rawPath, headers: cookie ? { cookie } : {} },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", () => resolve("error"));
      req.end();
    });
  const cookieOf = (token) => `dn_guest_session=${token}`;
  const forgedCookie = cookieOf(
    signJwt(
      "dn-session",
      "guest-session",
      { sub: "guest-x", room: "probe", role: "editor", permissions: ["viewReports"] },
      "wrong-secret",
    ),
  );
  const sessionInfo = async (cookie) => {
    const res = await fetch(`${base}/api/guest/session`, { headers: cookie ? { cookie } : {} });
    return { status: res.status, body: res.ok ? await res.json() : null };
  };
  const reviewerSession = await sessionInfo(cookieOf(reviewerToken));
  out.browserGuest = {
    waitingPage: await rawGet("/guest/waiting"),
    staticAsset: await rawGet("/_next/static/chunks/app-1a2b3c.js"),
    collaborativeNoCookie: await rawGet("/dashboard/collaborative"),
    collaborativeForged: await rawGet("/dashboard/collaborative", forgedCookie),
    collaborativeReviewer: await rawGet("/dashboard/collaborative", cookieOf(reviewerToken)),
    collaborativeRevoked: await rawGet("/dashboard/collaborative", cookieOf(editorToken)),
    otherPagesWithSession: [
      await rawGet("/dashboard", cookieOf(reviewerToken)),
      await rawGet("/dashboard/settings", cookieOf(reviewerToken)),
      await rawGet("/login", cookieOf(reviewerToken)),
      await rawGet("/_next/static/chunks/app.js.map"),
      await rawGet("/_next/static/../../secret.js"),
      await rawGet("/_next/static/%2e%2e/secret.js"),
      await rawGet("/_next/static/"),
    ],
    sessionNoCookie: (await sessionInfo()).status,
    sessionForged: (await sessionInfo(forgedCookie)).status,
    sessionRevoked: (await sessionInfo(cookieOf(editorToken))).status,
    sessionReviewer: {
      status: reviewerSession.status,
      role: reviewerSession.body?.role,
      permissions: reviewerSession.body?.permissions,
      leaksToken: JSON.stringify(reviewerSession.body).includes(reviewerToken),
    },
  };
  return out;
}

async function runScenarios(kind, tauri) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `dn-hub-${kind}-`));
  const port = 20000 + Math.floor(Math.random() * 20000);
  let hub = await startHub(kind, port, dir, tauri);
  const out = {};
  const a = connect(hub, { code: PAIR, name: "a" });
  const b = connect(hub, { code: PAIR, name: "b" });
  const first = [await settle(a), await settle(b)];
  a.doc.getMap("m").set("k", "from-a");
  const bSawA = await waitFor(() => b.doc.getMap("m").get("k") === "from-a");
  b.doc.getMap("m").set("k2", "from-b");
  const aSawB = await waitFor(() => a.doc.getMap("m").get("k2") === "from-b");
  out.authorizedSync = { both: first, bSawA, aSawB };

  for (const [label, options] of [
    ["wrongCode", { code: "000000" }],
    ["emptyCode", { code: "" }],
    ["noTokenAtAll", { token: "" }],
  ]) {
    const client = connect(hub, options);
    out[label] = await settle(client);
    client.provider.destroy();
  }
  const bare = connect(hub, { token: PAIR });
  out.bareStringToken = await settle(bare);
  bare.provider.destroy();

  out.sidecar = await probeSidecar(port);
  if (kind === "tauri") out.guestJoin = await probeGuestJoin(port);

  const guest = connect(hub, { code: GUEST, role: "editor", name: "guest" });
  const guestState = await settle(guest);
  guest.provider.setAwarenessField("user", { id: "g", name: "mallory", role: "host" });
  guest.doc.getMap("m").set("guest-write", "evil");
  await sleep(900);
  const observer = connect(hub, { code: PAIR, name: "observer" });
  await settle(observer);
  out.guestReadOnly = {
    ...guestState,
    guestSawExisting: guest.doc.getMap("m").get("k") === "from-a",
    writeReachedPeers:
      a.doc.getMap("m").has("guest-write") || observer.doc.getMap("m").has("guest-write"),
    observedRole:
      [...a.provider.awareness.getStates().values()].find((s) => s.user?.name === "mallory")?.user
        ?.role ?? null,
  };
  guest.provider.destroy();
  observer.provider.destroy();

  const viewer = connect(hub, { code: PAIR, role: "viewer", name: "viewer" });
  const viewerState = await settle(viewer);
  viewer.doc.getMap("m").set("viewer-write", "x");
  await sleep(700);
  out.viewerRole = { ...viewerState, writeReachedPeers: a.doc.getMap("m").has("viewer-write") };
  viewer.provider.destroy();

  b.provider.configuration.websocketProvider.webSocket.close();
  const reconnected = await waitFor(
    () => b.events.statuses.filter((s) => s === "connected").length >= 2,
    10000,
  );
  b.doc.getMap("m").set("after-reconnect", "yes");
  out.reconnect = {
    reconnected,
    writeAfterReconnectSeen: await waitFor(
      () => a.doc.getMap("m").get("after-reconnect") === "yes",
    ),
  };

  a.provider.destroy();
  b.provider.destroy();
  await stopHub(hub);
  hub = await startHub(kind, port, dir, tauri);
  const restarted = connect(hub, { code: PAIR, name: "after-restart" });
  const restartState = await settle(restarted);
  out.restart = {
    ...restartState,
    dataSurvived: await waitFor(
      () =>
        restarted.doc.getMap("m").get("k") === "from-a" &&
        restarted.doc.getMap("m").get("k2") === "from-b" &&
        restarted.doc.getMap("m").get("after-reconnect") === "yes",
    ),
  };
  restarted.provider.destroy();

  if (kind === "tauri") {
    out.rawSocketWithoutCredentials = await new Promise((resolve) => {
      const frames = [];
      const socket = new WebSocket(`ws://127.0.0.1:${port}`);
      socket.on("message", (data) => frames.push(data.length));
      socket.on("open", () => socket.send(Y.encodeStateAsUpdate(Object.assign(new Y.Doc(), {}))));
      setTimeout(() => {
        socket.close();
        resolve({ framesReceived: frames.length });
      }, 1000);
    });
    for (let i = 0; i < 41; i += 1) {
      const intruder = connect(hub, { code: `bad${i}` });
      await settle(intruder);
      intruder.provider.destroy();
    }
    const locked = connect(hub, { code: PAIR });
    out.lockoutAfter40Failures = await settle(locked);
    locked.provider.destroy();
  }
  await stopHub(hub);
  fs.rmSync(dir, { recursive: true, force: true });
  return out;
}

/** Required TLS: the hub started exactly as a release build runs (no cleartext hatch). */
async function probeTls(tauri) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dn-hub-tls-"));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const hub = await startHub("tauri", port, dir, tauri, { secure: true });
  await sleep(1500);
  const ca = fs.readFileSync(path.join(dir, "tls", "rootCA.pem"));
  const https = await import("node:https");
  const http = await import("node:http");
  const get = (options, lib = https) =>
    new Promise((resolve) => {
      const req = lib.get(
        { host: "127.0.0.1", port, path: "/health", timeout: 3000, ...options },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", (error) => resolve(error.code ?? "error"));
      req.on("timeout", () => req.destroy());
    });
  class TrustingWebSocket extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols, { ca });
    }
  }
  const provider = (polyfill, scheme) => {
    const events = { scope: null, statuses: [] };
    const doc = new Y.Doc();
    const p = new HocuspocusProvider({
      url: `${scheme}://127.0.0.1:${port}`,
      name: ROOM,
      document: doc,
      WebSocketPolyfill: polyfill,
      token: JSON.stringify({ code: PAIR, peerId: "tls", peerName: "tls", role: "editor" }),
      onAuthenticated: ({ scope }) => {
        events.scope = scope;
      },
    });
    return { p, events };
  };
  const trusted = provider(TrustingWebSocket, "wss");
  const untrusted = provider(WebSocket, "wss");
  const cleartext = provider(WebSocket, "ws");
  await waitFor(() => trusted.events.scope !== null, 4000);
  await sleep(1500);
  const out = {
    httpsWithTrustedCa: await get({ ca }),
    httpsWithoutTrustedCa: await get({}),
    httpsWithWrongHost: await get({ ca, servername: "evil.example" }),
    cleartextHttpOnTlsPort: await get({}, http),
    wssWithTrustedCa: trusted.events.scope,
    wssWithoutTrustedCa: untrusted.events.scope,
    cleartextWs: cleartext.events.scope,
    caKeyOnDisk: fs.existsSync(path.join(dir, "tls", "rootCA-key.pem")),
    leafKeyOnDisk: fs.existsSync(path.join(dir, "tls", "key.pem")),
  };
  for (const { p } of [trusted, untrusted, cleartext]) p.destroy();
  await stopHub(hub);
  fs.rmSync(dir, { recursive: true, force: true });
  return out;
}

const tauri = buildTauriHubHarness();
const oracle = await runScenarios("oracle", tauri);
const actual = await runScenarios("tauri", tauri);
actual.tls = await probeTls(tauri);

const failures = [];
// The dev oracle debounces its SQLite store and is stopped with SIGTERM, so it loses the last
// writes on restart; only the Tauri hub's restart persistence is asserted (below).
const oracleExempt = new Set(["restart", "guestJoin", "tls"]);
for (const key of Object.keys(oracle)) {
  if (oracleExempt.has(key)) continue;
  if (JSON.stringify(oracle[key]) !== JSON.stringify(actual[key]))
    failures.push(
      `${key}: oracle=${JSON.stringify(oracle[key])} tauri=${JSON.stringify(actual[key])}`,
    );
}
const expectations = {
  tls: (v) =>
    v.httpsWithTrustedCa === 200 &&
    typeof v.httpsWithoutTrustedCa === "string" &&
    v.httpsWithoutTrustedCa.includes("UNABLE_TO_VERIFY") &&
    v.httpsWithWrongHost === "ERR_TLS_CERT_ALTNAME_INVALID" &&
    v.cleartextHttpOnTlsPort !== 200 &&
    v.wssWithTrustedCa === "read-write" &&
    v.wssWithoutTrustedCa === null &&
    v.cleartextWs === null &&
    v.caKeyOnDisk === false &&
    v.leafKeyOnDisk === false,
  wrongCode: (v) => v.failed && !v.scope && !v.synced,
  emptyCode: (v) => v.failed && !v.scope && !v.synced,
  noTokenAtAll: (v) => v.failed && !v.scope && !v.synced,
  guestReadOnly: (v) =>
    v.scope === "readonly" &&
    v.guestSawExisting &&
    !v.writeReachedPeers &&
    v.observedRole === "viewer",
  viewerRole: (v) => v.scope === "readonly" && !v.writeReachedPeers,
  reconnect: (v) => v.reconnected && v.writeAfterReconnectSeen,
  restart: (v) => v.scope === "read-write" && v.dataSurvived,
  rawSocketWithoutCredentials: (v) => v.framesReceived === 0,
  lockoutAfter40Failures: (v) => v.failed && !v.scope,
  guestJoin: (v) =>
    v.forgedInvite === 401 &&
    v.wrongCode === 401 &&
    v.joinRedirect === 303 &&
    v.inviteReused === 410 &&
    v.pendingAsGuest === 401 &&
    v.pendingAsHost === 1 &&
    v.statusBeforeApproval === "pending" &&
    v.acceptBeforeApproval === 409 &&
    v.approveWithoutViewReports === 400 &&
    v.approveAsGuest === 401 &&
    v.approve === "reviewer" &&
    v.approveTwice === 409 &&
    v.statusAfterApproval === "reviewer" &&
    v.accept.status === 200 &&
    v.accept.role === "reviewer" &&
    v.accept.cookieSet &&
    v.accept.hasSessionToken &&
    !v.accept.pairingCodeReturned &&
    v.denied === "denied" &&
    v.reviewerClaimsEditor.scope === "readonly" &&
    v.reviewerClaimsHost.scope === "readonly" &&
    [v.forgedSession, v.expiredSession, v.foreignRoomSession, v.inviteAsSession].every(
      (r) => r.failed && !r.scope,
    ) &&
    v.moderationWithSession === 401 &&
    v.moderationWithGuestCode === 401 &&
    v.auditWithSession === 401 &&
    v.uploadReviewerWithoutPermission === 401 &&
    v.editorSession.scope === "read-write" &&
    v.editorUpload === 200 &&
    v.editorModeration === 401 &&
    v.revocation.scopeBefore === "read-write" &&
    v.revocation.openConnectionClosed &&
    v.revocation.reconnectDenied &&
    v.revocation.freshConnection.failed === "permission-denied" &&
    v.revocation.upload === 401 &&
    v.revocation.otherGuestStillWorks === "readonly" &&
    v.browserGuest.waitingPage === 200 &&
    v.browserGuest.staticAsset === 200 &&
    v.browserGuest.collaborativeNoCookie === 401 &&
    v.browserGuest.collaborativeForged === 401 &&
    v.browserGuest.collaborativeReviewer === 200 &&
    v.browserGuest.collaborativeRevoked === 401 &&
    v.browserGuest.otherPagesWithSession.every((status) => status === 404) &&
    v.browserGuest.sessionNoCookie === 401 &&
    v.browserGuest.sessionForged === 401 &&
    v.browserGuest.sessionRevoked === 401 &&
    v.browserGuest.sessionReviewer.status === 200 &&
    v.browserGuest.sessionReviewer.role === "reviewer" &&
    !v.browserGuest.sessionReviewer.leaksToken,
  sidecar: (v) =>
    v.statusCode === 200 &&
    !v.statusLeaksCodes &&
    v.auditAnonymous === 401 &&
    v.filesAnonymous === 401 &&
    v.guestUpload === 401 &&
    v.wrongUpload === 401 &&
    v.okUpload === 200 &&
    v.listedAfterUpload === 1 &&
    v.auditCode === 200,
};
for (const [key, holds] of Object.entries(expectations)) {
  if (!holds(actual[key]))
    failures.push(`${key}: expectation violated: ${JSON.stringify(actual[key])}`);
}
console.log(JSON.stringify({ oracle, tauri: actual }, null, 2));
if (failures.length > 0) {
  console.error(`collab hub conformance FAILED:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(
  "collab hub conformance: the Tauri hub matches the Hocuspocus oracle on every scenario",
);
process.exit(0);
