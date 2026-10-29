import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type CollabTlsMaterial = {
  cert: string;
  key: string;
  ca?: string;
};

/** Dev-only escape hatch; production LAN collab expects wss:// + mkcert material. */
export function collabInsecureTransportAllowed(): boolean {
  return process.env.DN_COLLAB_ALLOW_INSECURE_WS === "1";
}

export const COLLAB_TLS_SETUP_HINT =
  "LAN collaboration requires TLS (wss://). On this host (Electron), open Inviter sur le réseau local → " +
  "Confiance LAN sécurisée to run mkcert, then export rootCA.pem for browser guests to install on their OS. " +
  "Or run `pnpm collab:mkcert` and copy cert.pem, key.pem, and rootCA.pem into " +
  "<userData>/data-navigator/collab-tls/. Dev-only: DN_COLLAB_ALLOW_INSECURE_WS=1.";

export function collabTlsDirectory(userDataPath: string): string {
  return path.join(userDataPath, "data-navigator", "collab-tls");
}

function copyTlsFile(sourceDir: string, targetDir: string, name: string): void {
  const from = path.join(sourceDir, name);
  const to = path.join(targetDir, name);
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(targetDir, { recursive: true });
  if (!fs.existsSync(to)) {
    fs.copyFileSync(from, to);
  }
}

/** Import mkcert output from ~/.config/data-navigator/collab-tls when present. */
export function syncWellKnownCollabTlsIntoUserData(userDataPath: string): CollabTlsMaterial | null {
  const sourceDir = path.join(os.homedir(), ".config", "data-navigator", "collab-tls");
  const targetDir = collabTlsDirectory(userDataPath);
  copyTlsFile(sourceDir, targetDir, "cert.pem");
  copyTlsFile(sourceDir, targetDir, "key.pem");
  copyTlsFile(sourceDir, targetDir, "rootCA.pem");
  return resolveCollabTlsMaterial(userDataPath);
}

/** mkcert / operator-provided TLS material for LAN collaboration (wss://). */
export function resolveCollabTlsMaterial(userDataPath: string): CollabTlsMaterial | null {
  const envCert = process.env.COLLAB_TLS_CERT;
  const envKey = process.env.COLLAB_TLS_KEY;
  if (envCert && envKey && fs.existsSync(envCert) && fs.existsSync(envKey)) {
    return {
      cert: fs.readFileSync(envCert, "utf8"),
      key: fs.readFileSync(envKey, "utf8"),
      ca:
        process.env.COLLAB_TLS_CA && fs.existsSync(process.env.COLLAB_TLS_CA)
          ? fs.readFileSync(process.env.COLLAB_TLS_CA, "utf8")
          : undefined,
    };
  }

  const dir = collabTlsDirectory(userDataPath);
  const certPath = path.join(dir, "cert.pem");
  const keyPath = path.join(dir, "key.pem");
  const rootCaPath = path.join(dir, "rootCA.pem");
  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) return null;

  return {
    cert: fs.readFileSync(certPath, "utf8"),
    key: fs.readFileSync(keyPath, "utf8"),
    ca: fs.existsSync(rootCaPath) ? fs.readFileSync(rootCaPath, "utf8") : undefined,
  };
}

export function collabWebSocketScheme(tls: CollabTlsMaterial | null): "ws" | "wss" {
  return tls ? "wss" : "ws";
}

export function resolveCollabTlsForHub(userDataPath: string): CollabTlsMaterial | null {
  return resolveCollabTlsMaterial(userDataPath) ?? syncWellKnownCollabTlsIntoUserData(userDataPath);
}

/** Enforces wss:// policy for Online LAN collab unless DN_COLLAB_ALLOW_INSECURE_WS=1. */
export function assertCollabTlsPolicy(userDataPath: string): CollabTlsMaterial | null {
  const material = resolveCollabTlsForHub(userDataPath);
  if (collabInsecureTransportAllowed()) {
    return material;
  }
  if (!material) {
    throw new Error(COLLAB_TLS_SETUP_HINT);
  }
  if (!material.ca) {
    throw new Error(
      `${COLLAB_TLS_SETUP_HINT} rootCA.pem is required so Electron can verify private LAN certificates.`,
    );
  }
  return material;
}
