import { X509Certificate } from "node:crypto";
import type { Session } from "electron";
import { resolveCollabTlsMaterial } from "./collab-tls";
import { isPrivateLanHost } from "./network-egress";

function pemFromElectronCertificate(certificate: Electron.Certificate): string {
  const data = certificate.data?.trim();
  if (!data) return "";
  if (data.includes("BEGIN CERTIFICATE")) return data;
  const body = data.replace(/\s+/g, "");
  const wrapped = body.match(/.{1,64}/g)?.join("\n") ?? body;
  return `-----BEGIN CERTIFICATE-----\n${wrapped}\n-----END CERTIFICATE-----`;
}

/** Verify the server cert chains to our mkcert CA (private LAN only). */
export function verifyLanCertAgainstCa(
  certificatePem: string,
  caPem: string,
  hostname: string,
): boolean {
  if (!certificatePem || !caPem) return false;
  try {
    const leaf = new X509Certificate(certificatePem);
    const ca = new X509Certificate(caPem);
    if (!leaf.checkIssued(ca)) return false;
    if (!leaf.verify(ca.publicKey)) return false;
    const now = Date.now();
    const validFrom = new Date(leaf.validFrom).getTime();
    const validTo = new Date(leaf.validTo).getTime();
    if (Number.isNaN(validFrom) || Number.isNaN(validTo)) return false;
    if (now < validFrom || now > validTo) return false;
    return leaf.checkHost(hostname) !== undefined;
  } catch {
    return false;
  }
}

/**
 * Trust mkcert-issued certs on private LAN hosts so packaged Electron can use wss://.
 * Requires `rootCA.pem` beside hub cert/key (see `pnpm collab:mkcert`).
 */
export function installCollabLanCertificateTrust(
  electronSession: Session,
  userDataPath: string,
): void {
  const tlsMaterial = resolveCollabTlsMaterial(userDataPath);
  if (!tlsMaterial?.ca) return;

  const caPem = tlsMaterial.ca;

  electronSession.setCertificateVerifyProc((request, callback) => {
    const host = request.hostname?.trim().toLowerCase() ?? "";
    if (!host || !isPrivateLanHost(host)) {
      callback(-2);
      return;
    }

    if (request.verificationResult === "net::OK") {
      callback(0);
      return;
    }

    const pem = pemFromElectronCertificate(request.certificate);
    if (verifyLanCertAgainstCa(pem, caPem, host)) {
      callback(0);
      return;
    }

    callback(-2);
  });
}
