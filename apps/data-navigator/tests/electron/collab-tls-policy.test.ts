import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertCollabTlsPolicy,
  collabInsecureTransportAllowed,
  collabTlsDirectory,
} from "../../electron/collab-tls";

describe("collab TLS policy", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("requires mkcert material with CA unless insecure transport is allowed", () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), "dn-collab-tls-"));
    tempDirs.push(userData);
    const tlsDir = collabTlsDirectory(userData);
    fs.mkdirSync(tlsDir, { recursive: true });
    fs.writeFileSync(path.join(tlsDir, "cert.pem"), "cert");
    fs.writeFileSync(path.join(tlsDir, "key.pem"), "key");

    expect(collabInsecureTransportAllowed()).toBe(false);
    expect(() => assertCollabTlsPolicy(userData)).toThrow(/rootCA\.pem/);
  });

  it("allows missing TLS only when DN_COLLAB_ALLOW_INSECURE_WS=1", () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), "dn-collab-tls-"));
    tempDirs.push(userData);
    vi.stubEnv("DN_COLLAB_ALLOW_INSECURE_WS", "1");
    expect(assertCollabTlsPolicy(userData)).toBeNull();
  });
});
