import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  collabInsecureTransportAllowed,
  collabTlsDirectory,
  resolveCollabTlsMaterial,
} from "./collab-tls";

export type CollabTlsSetupStatus = {
  directory: string;
  hasCert: boolean;
  hasKey: boolean;
  hasRootCa: boolean;
  ready: boolean;
  mkcertOnPath: boolean;
  insecureTransportAllowed: boolean;
};

function lanIpv4Hosts(): string[] {
  const nets = os.networkInterfaces();
  const hosts = new Set(["localhost", "127.0.0.1"]);
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) hosts.add(net.address);
    }
  }
  return [...hosts];
}

export function mkcertAvailable(): boolean {
  try {
    execFileSync("mkcert", ["-CAROOT"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return true;
  } catch {
    return false;
  }
}

/** PEM file suitable for guest trust (mkcert root CA). */
export function validateCollabRootCaPem(pem: string): boolean {
  const trimmed = pem.trim();
  if (!trimmed.includes("BEGIN CERTIFICATE")) return false;
  try {
    new X509Certificate(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function getCollabTlsSetupStatus(userDataPath: string): CollabTlsSetupStatus {
  const dir = collabTlsDirectory(userDataPath);
  const hasCert = fs.existsSync(path.join(dir, "cert.pem"));
  const hasKey = fs.existsSync(path.join(dir, "key.pem"));
  const hasRootCa = fs.existsSync(path.join(dir, "rootCA.pem"));
  return {
    directory: dir,
    hasCert,
    hasKey,
    hasRootCa,
    ready: hasCert && hasKey && hasRootCa,
    mkcertOnPath: mkcertAvailable(),
    insecureTransportAllowed: collabInsecureTransportAllowed(),
  };
}

export function readGuestTrustPem(userDataPath: string): string {
  const material = resolveCollabTlsMaterial(userDataPath);
  if (!material?.ca) {
    throw new Error("rootCA.pem is missing. Configure LAN TLS on the host first.");
  }
  return material.ca.trim() + "\n";
}

export function importGuestTrustPem(userDataPath: string, pem: string): void {
  if (!validateCollabRootCaPem(pem)) {
    throw new Error("Invalid root CA certificate (PEM expected).");
  }
  const dir = collabTlsDirectory(userDataPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "rootCA.pem"), `${pem.trim()}\n`, "utf8");
}

export function exportGuestTrustToPath(userDataPath: string, destPath: string): void {
  const src = path.join(collabTlsDirectory(userDataPath), "rootCA.pem");
  if (!fs.existsSync(src)) {
    throw new Error("rootCA.pem is missing. Run LAN secure setup on this host first.");
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(src, destPath);
}

/** Generate mkcert material under `<userData>/data-navigator/collab-tls/`. */
export function provisionCollabTls(userDataPath: string): void {
  if (!mkcertAvailable()) {
    throw new Error(
      "mkcert not found on PATH. Install from https://github.com/FiloSottile/mkcert then retry.",
    );
  }

  const outDir = collabTlsDirectory(userDataPath);
  fs.mkdirSync(outDir, { recursive: true });

  try {
    execFileSync("mkcert", ["-install"], { stdio: "pipe" });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`mkcert -install failed: ${message}`);
  }

  const certPath = path.join(outDir, "cert.pem");
  const keyPath = path.join(outDir, "key.pem");
  const hosts = lanIpv4Hosts();

  try {
    execFileSync("mkcert", ["-cert-file", certPath, "-key-file", keyPath, ...hosts], {
      stdio: "pipe",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`mkcert certificate generation failed: ${message}`);
  }

  const caroot = execFileSync("mkcert", ["-CAROOT"], { encoding: "utf8" }).trim();
  const rootCa = path.join(caroot, "rootCA.pem");
  if (!fs.existsSync(rootCa)) {
    throw new Error("mkcert did not produce rootCA.pem in CAROOT.");
  }
  fs.copyFileSync(rootCa, path.join(outDir, "rootCA.pem"));
}
