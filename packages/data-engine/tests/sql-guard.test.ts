import { describe, expect, it } from "vitest";
import { assertReadOnlySql, sanitizeSql } from "../src/index.js";

describe("data-engine sql-guard", () => {
  it("sanitizes markdown code fences and whitespace", () => {
    const raw = "```sql\nSELECT * FROM users;\n```";
    expect(sanitizeSql(raw)).toBe("SELECT * FROM users");
  });

  it("permits pure SELECT and WITH queries", () => {
    expect(() => assertReadOnlySql("SELECT id, name FROM datasets")).not.toThrow();
    expect(() =>
      assertReadOnlySql("WITH cte AS (SELECT 1 AS num) SELECT num FROM cte"),
    ).not.toThrow();
  });

  it("rejects non-read-only queries (insert, update, delete, drop, attach)", () => {
    expect(() => assertReadOnlySql("INSERT INTO datasets VALUES (1, 'demo')")).toThrow(
      /only SELECT\/WITH/,
    );
    expect(() => assertReadOnlySql("SELECT 1; DROP TABLE datasets")).toThrow(
      /multiple statements|non-read-only/,
    );
    expect(() => assertReadOnlySql("ATTACH 'evil.db' AS evil")).toThrow();
  });

  it("rejects SET configuration mutations", () => {
    expect(() => assertReadOnlySql("SELECT 1 WHERE 1=0; SET memory_limit TO '16GB'")).toThrow(
      /multiple statements|SET configuration/,
    );
    expect(() => assertReadOnlySql("SET memory_limit = '16GB'")).toThrow(/SET configuration/);
  });
});
