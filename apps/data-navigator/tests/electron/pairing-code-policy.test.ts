/**
 * Machine-readable record of the LAN pairing-code security posture (see
 * docs/external-benchmarks/03-asvs-matrix.md, ASVS v5.0.0-6.5.x).
 *
 * These tests lock in the CURRENT intended behavior. They do not claim the
 * ASVS L2 bar is met: the 6-digit space is just under 20 bits (6.5.4) and
 * verification is stateless (no attempt counter). If the code policy changes,
 * these tests must be updated deliberately — that is their purpose.
 */
import { describe, expect, it } from "vitest";
import { generatePairingCode, pairingCodesMatch } from "@/../electron/collab-pairing";

describe("pairing-code security policy record", () => {
  it("generates 6-digit numeric codes (900000-code space)", () => {
    for (let i = 0; i < 50; i++) {
      const code = generatePairingCode();
      expect(code).toMatch(/^[1-9]\d{5}$/);
      expect(Number(code)).toBeGreaterThanOrEqual(100000);
      expect(Number(code)).toBeLessThanOrEqual(999999);
    }
  });

  it("documents the theoretical code space below the ASVS 6.5.4 20-bit bar", () => {
    // 900000 < 2^20 (1048576): log2(900000) ~= 19.78 bits. Known gap, mitigated
    // by CSPRNG generation, constant-time comparison, 5-minute invite TTL and
    // LAN-local scope. Lengthening the code is a UX decision, tracked as future work.
    expect(900000).toBeLessThan(2 ** 20);
    expect(Math.log2(900000)).toBeGreaterThan(19.7);
  });

  it("verification is stateless: repeated mismatches never lock out (no throttle)", () => {
    const expected = generatePairingCode();
    for (let i = 0; i < 25; i++) {
      expect(pairingCodesMatch(expected, "000000")).toBe(false);
    }
    // The legitimate code still verifies afterwards — no counter tripped.
    expect(pairingCodesMatch(expected, expected)).toBe(true);
  });
});
