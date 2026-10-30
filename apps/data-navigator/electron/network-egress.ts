import { isPrivateLanHost } from "../src/platform/lan/private-lan-host";
import type { WorkspaceRuntimeMode } from "./runtime-workspace-mode";

export { isPrivateLanHost };

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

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
        if (protocol === "ws:" && process.env.DN_COLLAB_ALLOW_INSECURE_WS !== "1") {
          return false;
        }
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
