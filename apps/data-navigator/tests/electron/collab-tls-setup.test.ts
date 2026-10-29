import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { collabTlsDirectory } from "../../electron/collab-tls";
import {
  getCollabTlsSetupStatus,
  importGuestTrustPem,
  validateCollabRootCaPem,
} from "../../electron/collab-tls-setup";

function tryGenerateTestCaPem(): string | null {
  try {
    return execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-keyout",
        "/dev/null",
        "-out",
        "/dev/stdout",
        "-days",
        "365",
        "-nodes",
        "-subj",
        "/CN=Test Collab CA",
      ],
      { encoding: "utf8" },
    );
  } catch {
    return null;
  }
}

describe("collab TLS setup", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects non-PEM trust material", () => {
    expect(validateCollabRootCaPem("not a cert")).toBe(false);
    expect(
      validateCollabRootCaPem(
        "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----",
      ),
    ).toBe(false);
  });

  it("reports setup status from collab-tls directory", () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), "dn-collab-status-"));
    tempDirs.push(userData);
    const dir = collabTlsDirectory(userData);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "cert.pem"), "cert");
    fs.writeFileSync(path.join(dir, "key.pem"), "key");

    const status = getCollabTlsSetupStatus(userData);
    expect(status.hasCert).toBe(true);
    expect(status.hasKey).toBe(true);
    expect(status.hasRootCa).toBe(false);
    expect(status.ready).toBe(false);
  });

  it("writes imported root CA to collab-tls directory", () => {
    const pem = tryGenerateTestCaPem();
    if (!pem || !validateCollabRootCaPem(pem)) return;

    const userData = fs.mkdtempSync(path.join(os.tmpdir(), "dn-collab-import-"));
    tempDirs.push(userData);
    expect(() => importGuestTrustPem(userData, "garbage")).toThrow(/Invalid root CA/);

    importGuestTrustPem(userData, pem);
    const status = getCollabTlsSetupStatus(userData);
    expect(status.hasRootCa).toBe(true);
    expect(fs.existsSync(path.join(collabTlsDirectory(userData), "rootCA.pem"))).toBe(true);
  });
});
