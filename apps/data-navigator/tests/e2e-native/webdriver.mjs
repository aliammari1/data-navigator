// Minimal W3C WebDriver client (no dependencies) for the native Tauri shell.
// Talks to `tauri-driver` (which proxies WebKitWebDriver on Debian/Ubuntu).
function baseUrl() {
  return process.env.TAURI_DRIVER_URL ?? "http://127.0.0.1:4444";
}

async function call(method, path, body, timeoutMs = 30_000) {
  const response = await fetch(`${baseUrl()}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Without an explicit timeout a wedged driver (e.g. the app died at launch
    // under tauri-driver) makes fetch hang until Node's 300s headers timeout.
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(
      `${method} ${path}: ${json.value?.error ?? response.status}: ${json.value?.message ?? ""}`,
    );
  }
  return json.value;
}

const ELEMENT = "element-6066-11e4-a8b7-8a7c1c5f4d4e";

export async function openSession(application) {
  // Session creation launches the app; give it longer than routine calls.
  const created = await call(
    "POST",
    "/session",
    {
      capabilities: { alwaysMatch: { "tauri:options": { application } } },
    },
    120_000,
  );
  const id = created.sessionId;
  const s = (path) => `/session/${id}${path}`;
  const api = {
    id,
    goto: (url) => call("POST", s("/url"), { url }),
    url: () => call("GET", s("/url")),
    script: (source, args = []) => call("POST", s("/execute/sync"), { script: source, args }),
    async scriptAsync(source, args = []) {
      return call("POST", s("/execute/async"), { script: source, args });
    },
    async find(selector) {
      const found = await call("POST", s("/element"), { using: "css selector", value: selector });
      return found[ELEMENT];
    },
    click: (el) => call("POST", s(`/element/${el}/click`), {}),
    type: (el, text) => call("POST", s(`/element/${el}/value`), { text }),
    text: (el) => call("GET", s(`/element/${el}/text`)),
    async diagnose() {
      // Best-effort snapshot of where the page actually is, for CI logs.
      try {
        const [url, state, body] = await Promise.all([
          api.url().catch(() => "?"),
          api.script("return document.readyState").catch(() => "?"),
          api.script("return (document.body?.innerText ?? '').slice(0, 500)").catch(() => "?"),
        ]);
        return `url=${url} readyState=${state} body=${JSON.stringify(body)}`;
      } catch {
        return "(diagnose failed)";
      }
    },
    async waitFor(selector, timeoutMs = 60_000) {
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        try {
          return await api.find(selector);
        } catch (error) {
          if (Date.now() > deadline)
            throw new Error(
              `timeout waiting for ${selector}: ${error.message} | ${await api.diagnose()}`,
            );
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    },
    async waitUntil(predicate, label, timeoutMs = 60_000) {
      const deadline = Date.now() + timeoutMs;
      while (!(await predicate())) {
        if (Date.now() > deadline) throw new Error(`timeout: ${label}`);
        await new Promise((r) => setTimeout(r, 500));
      }
    },
    close: () => call("DELETE", s("")),
  };
  return api;
}
