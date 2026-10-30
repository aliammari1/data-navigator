import { describe, expect, it } from "vitest";
import { verifyLanCertAgainstCa } from "../../electron/install-collab-cert-trust";

describe("verifyLanCertAgainstCa", () => {
  it("returns false for missing certificate or CA PEM", () => {
    expect(verifyLanCertAgainstCa("", "", "localhost")).toBe(false);
    expect(verifyLanCertAgainstCa("cert", "", "localhost")).toBe(false);
    expect(verifyLanCertAgainstCa("", "ca", "localhost")).toBe(false);
  });

  it("returns false for malformed PEM strings", () => {
    expect(verifyLanCertAgainstCa("not-a-cert", "not-a-ca", "192.168.1.10")).toBe(false);
  });
});
