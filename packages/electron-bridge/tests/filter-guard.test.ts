import { describe, expect, it } from "vitest";
import { assertSafeFilterFragment, stripStringLiterals } from "../src/index.js";

describe("electron-bridge filter-guard", () => {
  it("strips string literals cleanly", () => {
    const raw = "status = 'UPDATE_PENDING' AND name = 'O''Reilly'";
    expect(stripStringLiterals(raw)).toBe("status = '' AND name = ''");
  });

  it("permits safe filter expressions even with sensitive keywords inside string literals", () => {
    const safe = "status = 'UPDATE_PENDING' AND region = 'TUNIS'";
    expect(assertSafeFilterFragment(safe)).toBe(safe);
  });

  it("rejects statement separators, comments and destructive SQL keywords outside strings", () => {
    expect(() => assertSafeFilterFragment("1=1; DROP TABLE users")).toThrow(/statement separator/);
    expect(() => assertSafeFilterFragment("1=1 -- bypass")).toThrow(/SQL comments/);
    expect(() =>
      assertSafeFilterFragment("1=1 UNION SELECT * FROM read_csv('/etc/passwd')"),
    ).toThrow(/file\/IO functions/);
  });

  it("rejects SET configuration in filter fragments", () => {
    expect(() => assertSafeFilterFragment("1=1 AND SET allowed_directories TO '/tmp'")).toThrow(
      /statement keywords/,
    );
  });

  it("rejects FROM/JOIN string-literal table sources and secret/setting functions", () => {
    expect(() => assertSafeFilterFragment("x IN (SELECT * FROM '/etc/passwd')")).toThrow(
      /string-literal table source/,
    );
    expect(() =>
      assertSafeFilterFragment("x IN (SELECT * FROM t JOIN '/tmp/a.parquet' ON 1=1)"),
    ).toThrow(/string-literal table source/);
    expect(() => assertSafeFilterFragment("x IN (SELECT * FROM duckdb_secrets())")).toThrow(
      /file\/IO functions/,
    );
    expect(() => assertSafeFilterFragment("current_setting('allowed_directories') != ''")).toThrow(
      /file\/IO functions/,
    );
  });

  it("rejects E-prefixed string-literal table sources and quoted function identifiers", () => {
    expect(() => assertSafeFilterFragment("x IN (SELECT * FROM E'/etc/passwd')")).toThrow(
      /string-literal table source/,
    );
    expect(() =>
      assertSafeFilterFragment(`x IN (SELECT * FROM "read_csv"('/etc/passwd'))`),
    ).toThrow(/file\/IO functions/);
  });
});
