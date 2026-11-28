import { describe, expect, it } from "vitest";
import { assertReadOnlySql, assertReadOnlySqlFragment, sanitizeSql } from "../src/index.js";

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

  it("permits keywords, semicolons, and comments inside single-quoted string literals", () => {
    expect(assertReadOnlySql("SELECT * FROM events WHERE action = 'delete'")).toBe(
      "SELECT * FROM events WHERE action = 'delete'",
    );
    expect(
      assertReadOnlySql("SELECT * FROM events WHERE note = 'O''Reilly; -- drop /* x */'"),
    ).toBe("SELECT * FROM events WHERE note = 'O''Reilly; -- drop /* x */'");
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

  it("rejects SQL comments outside string literals", () => {
    expect(() => assertReadOnlySql("SELECT 1 -- trailing comment")).toThrow(/comments/);
    expect(() => assertReadOnlySql("SELECT * FROM read_text/**/('/etc/passwd')")).toThrow(
      /comments/,
    );
  });

  it("rejects FROM/JOIN string-literal table sources", () => {
    expect(() => assertReadOnlySql("SELECT * FROM '/etc/passwd'")).toThrow(
      /string-literal table source/,
    );
    expect(() => assertReadOnlySql("SELECT * FROM t JOIN '/tmp/secret.parquet' ON 1=1")).toThrow(
      /string-literal table source/,
    );
  });

  it("rejects dangerous file/IO/env/secret functions", () => {
    expect(() => assertReadOnlySql("SELECT * FROM read_csv('/etc/passwd')")).toThrow(
      /dangerous file\/IO\/env function/,
    );
    expect(() => assertReadOnlySql("SELECT * FROM parquet_metadata('/tmp/a.parquet')")).toThrow(
      /dangerous file\/IO\/env function/,
    );
    expect(() => assertReadOnlySql("SELECT glob('/etc/*')")).toThrow(
      /dangerous file\/IO\/env function/,
    );
    expect(() => assertReadOnlySql("SELECT getenv('HOME')")).toThrow(
      /dangerous file\/IO\/env function/,
    );
    expect(() => assertReadOnlySql("SELECT * FROM duckdb_secrets()")).toThrow(
      /dangerous file\/IO\/env function/,
    );
    expect(() => assertReadOnlySql("SELECT current_setting('allowed_directories')")).toThrow(
      /dangerous file\/IO\/env function/,
    );
  });

  it("allows read_parquet only when allowReadParquet is explicitly enabled", () => {
    expect(() =>
      assertReadOnlySqlFragment("SELECT * FROM read_parquet('/managed/ds_1.parquet')"),
    ).toThrow(/dangerous file\/IO\/env function/);
    expect(
      assertReadOnlySqlFragment("SELECT * FROM read_parquet('/managed/ds_1.parquet')", {
        allowReadParquet: true,
      }),
    ).toBe("SELECT * FROM read_parquet('/managed/ds_1.parquet')");
    expect(() =>
      assertReadOnlySqlFragment("SELECT * FROM read_csv('/managed/ds_1.csv')", {
        allowReadParquet: true,
      }),
    ).toThrow(/dangerous file\/IO\/env function/);
  });

  it("rejects SET configuration mutations", () => {
    expect(() => assertReadOnlySql("SELECT 1 WHERE 1=0; SET memory_limit TO '16GB'")).toThrow(
      /multiple statements|SET configuration/,
    );
    expect(() => assertReadOnlySql("SET memory_limit = '16GB'")).toThrow(/SET configuration/);
  });

  it("rejects E-prefixed string-literal table sources and quoted function identifiers", () => {
    expect(() => assertReadOnlySql("SELECT * FROM E'/etc/passwd'")).toThrow(
      /string-literal table source/,
    );
    expect(() => assertReadOnlySql(`SELECT * FROM "read_csv"('/etc/passwd')`)).toThrow(
      /dangerous file\/IO\/env function/,
    );
  });
});
