import { describe, expect, it } from "vitest";
import { assertReadOnlySql, sanitizeSql } from "@/platform/duckdb/sql-guard";

describe("sanitizeSql", () => {
  it("strips markdown sql fences", () => {
    expect(sanitizeSql("```sql\nSELECT 1\n```")).toBe("SELECT 1");
  });

  it("strips bare fences", () => {
    expect(sanitizeSql("```\nSELECT a FROM t\n```")).toBe("SELECT a FROM t");
  });

  it("strips leading line comments", () => {
    expect(sanitizeSql("-- generated\nSELECT 1")).toBe("SELECT 1");
  });

  it("strips leading block comments", () => {
    expect(sanitizeSql("/* note */ SELECT 1")).toBe("SELECT 1");
  });

  it("strips trailing semicolons and invisible chars", () => {
    expect(sanitizeSql("SELECT 1;;;")).toBe("SELECT 1");
    expect(sanitizeSql("SEL\u200BECT 1")).toBe("SELECT 1");
  });
});

describe("assertReadOnlySql", () => {
  it("accepts plain SELECT and WITH", () => {
    expect(assertReadOnlySql("SELECT a FROM t")).toBe("SELECT a FROM t");
    expect(assertReadOnlySql("with x as (select 1) select * from x")).toBe(
      "with x as (select 1) select * from x",
    );
  });

  it("accepts fenced LLM output", () => {
    expect(assertReadOnlySql("```sql\nSELECT 1\n```")).toBe("SELECT 1");
  });

  it("rejects non-SELECT statements", () => {
    expect(() => assertReadOnlySql("DELETE FROM t")).toThrow(/only SELECT\/WITH/);
    expect(() => assertReadOnlySql("")).toThrow(/only SELECT\/WITH/);
  });

  it("rejects forbidden keywords even inside SELECT", () => {
    expect(() => assertReadOnlySql("SELECT * FROM t; DROP TABLE t")).toThrow();
    expect(() => assertReadOnlySql("SELECT load('x')")).toThrow(/non-read-only/);
  });

  it("permits standard scalar replace() function calls while blocking REPLACE INTO", () => {
    expect(assertReadOnlySql("SELECT replace(title, 'a', 'b') FROM t")).toBe(
      "SELECT replace(title, 'a', 'b') FROM t",
    );
    expect(() => assertReadOnlySql("REPLACE INTO t VALUES (1)")).toThrow();
  });

  it("rejects file-IO, env, secret functions and string-literal table sources", () => {
    expect(() => assertReadOnlySql("SELECT * FROM read_csv('/etc/passwd')")).toThrow(
      /dangerous file\/IO\/env function/,
    );
    expect(() => assertReadOnlySql("SELECT * FROM '/etc/passwd'")).toThrow(
      /string-literal table source/,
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

  it("rejects inline comments outside string literals", () => {
    expect(() => assertReadOnlySql("SELECT 1 -- comment")).toThrow(/comments/);
    expect(() => assertReadOnlySql("SELECT * FROM read_text/**/('/etc/passwd')")).toThrow(
      /comments/,
    );
  });

  it("rejects stacked statements", () => {
    expect(() => assertReadOnlySql("SELECT 1; SELECT 2")).toThrow(/multiple statements/);
  });

  it("permits keywords and semicolons inside single-quoted string literals", () => {
    expect(assertReadOnlySql("SELECT 'a;b'")).toBe("SELECT 'a;b'");
    expect(assertReadOnlySql("SELECT * FROM t WHERE action = 'delete'")).toBe(
      "SELECT * FROM t WHERE action = 'delete'",
    );
  });
});
