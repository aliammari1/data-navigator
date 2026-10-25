import type { WorkspaceRuntimeMode } from "./runtime-workspace-mode";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** RFC1918 + RFC3927 (IPv4 link-local) + RFC4193 (IPv6 ULA) + RFC4291 (IPv6 link-local) (LAN collaboration only). */
export function isPrivateLanHost(hostname: string): boolean {
  let host = hostname.trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  const zoneIndex = host.indexOf("%");
  if (zoneIndex !== -1) {
    host = host.slice(0, zoneIndex);
  }

  if (LOOPBACK.has(host) || LOOPBACK.has(`[${host}]`)) return true;
  if (host.endsWith(".local")) return true;

  // IPv6 Link-Local (fe80::/10)
  if (/^fe[89ab][0-9a-f]:/i.test(host)) return true;
  // IPv6 Unique Local Address (fc00::/7)
  if (/^f[cd][0-9a-f]{2}:/i.test(host)) return true;

  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK.has(hostname.trim().toLowerCase());
}

function sameAppPort(target: URL, appOrigin: string): boolean {
  try {
    const app = new URL(appOrigin);
    return target.port === app.port;
  } catch {
    return false;
  }
}

const SAFE_SCHEMES = new Set([
  "about:",
  "blob:",
  "data:",
  "pyodide:",
  "devtools:",
  "chrome-devtools:",
  "chrome-extension:",
  "chrome:",
]);

/**
 * Renderer egress policy: never hit the public internet. Loopback app traffic is
 * always allowed; LAN private IPs are allowed only in Online workspace mode.
 */
export function shouldAllowRendererRequest(
  url: string,
  mode: WorkspaceRuntimeMode,
  appOrigin?: string,
): boolean {
  try {
    const target = new URL(url);
    const protocol = target.protocol;

    if (SAFE_SCHEMES.has(protocol)) return true;

    if (
      protocol === "http:" ||
      protocol === "https:" ||
      protocol === "ws:" ||
      protocol === "wss:"
    ) {
      if (!appOrigin) return false;

      if (isLoopbackHost(target.hostname) && sameAppPort(target, appOrigin)) {
        return true;
      }

      if (mode === "online" && isPrivateLanHost(target.hostname)) {
        return true;
      }

      return false;
    }

    return false;
  } catch {
    return false;
  }
}

/** Never open arbitrary external URLs from the app shell. */
export function shouldOpenExternalUrl(_url: string, _mode: WorkspaceRuntimeMode): boolean {
  return false;
}
