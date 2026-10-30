import { describe, expect, it } from "vitest";
import { assertReadOnlySqlFragment } from "../../electron/duckdb-service";

describe("assertReadOnlySqlFragment", () => {
  it("allows simple predicates", () => {
    expect(assertReadOnlySqlFragment("status = 'ok'")).toBe("status = 'ok'");
  });

  it("blocks file-reading functions inside WHERE fragments", () => {
    expect(() =>
      assertReadOnlySqlFragment("1=1 OR EXISTS (SELECT 1 FROM read_csv('/etc/passwd'))"),
    ).toThrow(/Unsafe SQL function blocked/);
  });

  it("blocks statement separators and SET TO configuration", () => {
    expect(() => assertReadOnlySqlFragment("status = 'ok'; status = 'bad'")).toThrow(/separators/);
    expect(() => assertReadOnlySqlFragment("1=1 AND x SET allowed_directories TO '/tmp'")).toThrow(
      /SET configuration/,
    );
  });
});
