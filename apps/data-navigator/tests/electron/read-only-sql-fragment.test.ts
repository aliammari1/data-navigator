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
});
