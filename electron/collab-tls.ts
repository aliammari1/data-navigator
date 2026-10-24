import fs from "node:fs";
import path from "node:path";

export type CollabTlsMaterial = {
  cert: string;
  key: string;
  ca?: string;
};

export function collabTlsDirectory(userDataPath: string): string {
  return path.join(userDataPath, "data-navigator", "collab-tls");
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
