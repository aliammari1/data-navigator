import crypto from "node:crypto";
import fs from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import { isIP } from "node:net";
import path from "node:path";
import { resolveDevDataDir } from "@/server/dev-data-dir";

const DENIED_LAN_PATHS = [
  "/api/guest/approve",
  "/api/guest/deny",
  "/api/guest/pending",
  "/api/guest/secret",
  "/api/lan/discover",
] as const;

type ApprovedCache = {
  filePath: string;
  mtimeMs: number;
  ips: Set<string>;
};

let approvedCache: ApprovedCache | null = null;

function approvalFile(): string {
  return path.join(process.env.APP_USER_DATA ?? resolveDevDataDir(), "lan-approved-ips.json");
}

function readApproved(): Set<string> {
  const filePath = approvalFile();
  try {
    const stat = fs.statSync(filePath);
    if (
      approvedCache &&
      approvedCache.filePath === filePath &&
      approvedCache.mtimeMs === stat.mtimeMs
    ) {
      return approvedCache.ips;
    }
    const value: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const ips = new Set(
      Array.isArray(value) ? value.filter((ip): ip is string => typeof ip === "string") : [],
    );
    approvedCache = { filePath, mtimeMs: stat.mtimeMs, ips };
    return ips;
  } catch {
    approvedCache = null;
    return new Set();
  }
}

function normalizePeerIp(value: string | null | undefined): string | null {
  if (!value) return null;
  const ip = value.startsWith("::ffff:") ? value.slice(7) : value;
  return isIP(ip) === 4 ? ip : null;
}

export function approveLanIp(value: string | null | undefined): void {
  const ip = normalizePeerIp(value);
  if (!ip) return;
  const approved = new Set(readApproved());
  approved.add(ip);
  const filePath = approvalFile();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.lan-approved-ips.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`,
  );
  try {
    fs.writeFileSync(tempPath, JSON.stringify([...approved]), { mode: 0o600 });
    fs.renameSync(tempPath, filePath);
    approvedCache = null;
  } catch (error) {
    try {
      fs.unlinkSync(tempPath);
    } catch {
      // best-effort cleanup of temp file
    }
    throw error;
  }
}

function isApprovedLanIp(value: string | null | undefined): boolean {
  const ip = normalizePeerIp(value);
  return ip !== null && readApproved().has(ip);
}

export function clearApprovedLanIps(): void {
  approvedCache = null;
  try {
    fs.unlinkSync(approvalFile());
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

function hasUnsafePathSequence(value: string): boolean {
  return (
    value.includes("..") || value.includes("//") || value.includes("\\") || value.includes("\0")
  );
}

function canonicalizeLanPathname(rawPath: string): string | null {
  if (!rawPath.startsWith("/")) return null;
  const rawPathname = rawPath.split(/[?#]/, 1)[0];
  if (hasUnsafePathSequence(rawPathname)) return null;

  let decodedRaw: string;
  try {
    decodedRaw = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  if (hasUnsafePathSequence(decodedRaw)) return null;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawPath, "http://127.0.0.1");
  } catch {
    return null;
  }
  if (parsedUrl.origin !== "http://127.0.0.1") return null;

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    return null;
  }
  if (hasUnsafePathSequence(decodedPathname)) return null;

  let pathname = path.posix.normalize(decodedPathname);
  if (pathname.length > 1) {
    pathname = pathname.replace(/\/+$/, "");
  }
  return pathname;
}

export function mayRequestLanPath(value: string | null | undefined, rawPath: string): boolean {
  const pathname = canonicalizeLanPathname(rawPath);
  if (pathname === null) return false;
  if (
    DENIED_LAN_PATHS.some((denied) => pathname === denied || pathname.startsWith(`${denied}/`))
  ) {
    return false;
  }
  if (isApprovedLanIp(value)) return true;
  return (
    pathname === "/guest/join" ||
    pathname === "/guest/waiting" ||
    pathname === "/api/guest/status" ||
    pathname === "/api/guest/accept" ||
    pathname.startsWith("/_next/static/") ||
    pathname === "/_next/image" ||
    pathname === "/icon.png"
  );
}

export function lanProxyHeaders(
  incoming: IncomingHttpHeaders,
  peerIp: string | undefined,
  listenerIp: string,
  port: number,
): IncomingHttpHeaders {
  const headers = { ...incoming };
  delete headers.forwarded;
  return {
    ...headers,
    host: `127.0.0.1:${port}`,
    "x-forwarded-for": normalizePeerIp(peerIp) ?? "",
    "x-forwarded-host": `${listenerIp}:${port}`,
    "x-forwarded-proto": "http",
    "x-forwarded-port": String(port),
    "x-real-ip": normalizePeerIp(peerIp) ?? "",
  };
}
