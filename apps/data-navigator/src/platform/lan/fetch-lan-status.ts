import { isPrivateLanHost } from "@/platform/lan/private-lan-host";

const DISCOVERY_PATH = "/lan/status";
const MAX_RESPONSE_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 5_000;

function normalizeHttpBase(input: string): URL {
  const trimmed = input.trim().replace(/\/$/, "");
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  const url = new URL(withScheme);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("LAN discovery requires an http or https base URL.");
  }
  if (!isPrivateLanHost(url.hostname)) {
    throw new Error("LAN discovery URL must target a private LAN host.");
  }
  url.pathname = DISCOVERY_PATH;
  url.search = "";
  url.hash = "";
  return url;
}

/** Server-side fetch of the public LAN sidecar discovery JSON (no browser CORS). */
export async function fetchLanStatusFromSidecar(
  baseHttpUrl: string,
  options?: { timeoutMs?: number },
): Promise<Record<string, unknown>> {
  const target = normalizeHttpBase(baseHttpUrl);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(target.toString(), {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`LAN discovery failed: HTTP ${res.status}`);
    }
    const rawContentLength = res.headers?.get("content-length");
    const contentLength = rawContentLength ? Number(rawContentLength) : Number.NaN;
    if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
      controller.abort();
      throw new Error("LAN discovery response too large.");
    }
    let buffer: Buffer;
    if (res.body) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_RESPONSE_BYTES) {
            controller.abort();
            await reader.cancel().catch(() => {});
            throw new Error("LAN discovery response too large.");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      buffer = Buffer.concat(chunks, totalBytes);
    } else {
      buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length > MAX_RESPONSE_BYTES) {
        throw new Error("LAN discovery response too large.");
      }
    }
    const parsed: unknown = JSON.parse(buffer.toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("LAN discovery returned invalid JSON.");
    }
    return parsed as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}
