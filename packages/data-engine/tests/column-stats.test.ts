import { describe, expect, it, vi } from "vitest";
import {
  buildColumnStatsSQL,
  fetchColumnStatsWithQuery,
  NUM_BINS,
  type StatColumn,
  shapeCategoricalColumnStats,
  shapeColumnStats,
  shapeNumericColumnStats,
  TOP_K,
} from "../src/index.js";

const BASE = 'SELECT * FROM "ds_view"';

function col(name: string, type: StatColumn["type"]): StatColumn {
  return { name, type };
}

describe("buildColumnStatsSQL", () => {
  it("emits a numeric single-scan histogram query with quoted identifiers", () => {
    const { kind, sql } = buildColumnStatsSQL(BASE, col('we"ird', "number"));
    expect(kind).toBe("numeric");
    expect(sql).toContain("WITH __cs_src AS (");
    expect(sql).toContain(BASE);
    expect(sql).toContain('CAST("we""ird" AS DOUBLE)');
    expect(sql).toContain(`range(0, ${NUM_BINS})`);
    expect(sql).toContain("NULLIF(a.mx - a.mn, 0)");
  });

  it("emits a categorical top-K query for non-numeric column types", () => {
    for (const type of ["string", "date", "boolean", "unknown"] as const) {
      const { kind, sql } = buildColumnStatsSQL(BASE, col("status", type));
      expect(kind).toBe("categorical");
      expect(sql).toContain('CAST("status" AS VARCHAR) AS value');
      expect(sql).toContain(`LIMIT ${TOP_K}`);
      expect(sql).toContain("LEFT JOIN __cs_top t ON TRUE");
    }
  });

  it("strips trailing semicolons from baseSql so the wrapping CTE stays valid", () => {
    const { sql } = buildColumnStatsSQL('SELECT * FROM "v";;; ', col("x", "number"));
    expect(sql).not.toContain('"v";');
    expect(sql).toContain('SELECT * FROM "v"');
  });
});

describe("shapeNumericColumnStats", () => {
  it("shapes a full 12-bin profile and coerces bigint values", () => {
    const counts = [5, 3, 2, 7, 1, 0, 4, 6, 2, 3, 1, 0];
    const rows = counts.map((cnt, bin) => ({
      bin,
      cnt: BigInt(cnt),
      mn: 0,
      mx: 120,
      av: 55.25,
      distinct_count: BigInt(15),
      total: BigInt(40),
      nulls: BigInt(6),
    }));

    expect(shapeNumericColumnStats(rows)).toEqual({
      kind: "numeric",
      min: 0,
      max: 120,
      avg: 55.25,
      distinct: 15,
      nulls: 6,
      total: 40,
      bins: counts.map((count, i) => ({ lo: i * 10, hi: (i + 1) * 10, count })),
    });
  });

  it("collapses min === max into a single bin with all non-null rows", () => {
    const stats = shapeNumericColumnStats([
      { bin: 0, cnt: 9, mn: 42, mx: 42, av: 42, distinct_count: 1, total: 10, nulls: 1 },
    ]);
    expect(stats).toEqual({
      kind: "numeric",
      min: 42,
      max: 42,
      avg: 42,
      distinct: 1,
      nulls: 1,
      total: 10,
      bins: [{ lo: 42, hi: 42, count: 9 }],
    });
  });

  it("handles empty rows, all-null columns, string-encoded values, and out-of-range bins", () => {
    expect(shapeNumericColumnStats([])).toEqual({
      kind: "numeric",
      min: null,
      max: null,
      avg: null,
      distinct: 0,
      nulls: 0,
      total: 0,
      bins: [],
    });

    const outOfRange = shapeNumericColumnStats([
      {
        bin: NUM_BINS,
        cnt: "99",
        mn: "0",
        mx: "10",
        av: "5",
        distinct_count: "2",
        total: "2",
        nulls: "0",
      },
    ]);
    expect(outOfRange.bins).toHaveLength(NUM_BINS);
    expect(outOfRange.bins.every((b) => b.count === 0)).toBe(true);
  });
});

describe("shapeCategoricalColumnStats", () => {
  it("shapes top values, skips null entries, and stringifies non-string values", () => {
    const stats = shapeCategoricalColumnStats([
      { distinct_count: 3n, total: 10n, nulls: 1n, value: "A", cnt: 5n },
      { distinct_count: 3n, total: 10n, nulls: 1n, value: 42, cnt: 2 },
      { distinct_count: 3n, total: 10n, nulls: 1n, value: null, cnt: null },
    ]);
    expect(stats).toEqual({
      kind: "categorical",
      distinct: 3,
      total: 10,
      nulls: 1,
      top: [
        { value: "A", count: 5 },
        { value: "42", count: 2 },
      ],
    });
  });

  it("dispatches correctly via shapeColumnStats", () => {
    expect(shapeColumnStats("numeric", []).kind).toBe("numeric");
    expect(shapeColumnStats("categorical", []).kind).toBe("categorical");
  });
});

describe("fetchColumnStatsWithQuery", () => {
  it("executes the compiled query and shapes the result", async () => {
    const runQuery = vi
      .fn()
      .mockResolvedValue([{ distinct_count: 1, total: 2, nulls: 0, value: "ok", cnt: 2 }]);
    const stats = await fetchColumnStatsWithQuery(runQuery, BASE, col("status", "string"));
    expect(runQuery).toHaveBeenCalledTimes(1);
    expect(stats).toEqual({
      kind: "categorical",
      distinct: 1,
      total: 2,
      nulls: 0,
      top: [{ value: "ok", count: 2 }],
    });
  });

  it("normalizes thrown errors and non-Error rejections", async () => {
    const runQueryError = vi.fn().mockRejectedValue(new Error("syntax error"));
    await expect(
      fetchColumnStatsWithQuery(runQueryError, BASE, col("x", "number")),
    ).rejects.toThrow("syntax error");

    const runQueryString = vi.fn().mockRejectedValue("connection lost");
    await expect(
      fetchColumnStatsWithQuery(runQueryString, BASE, col("x", "string")),
    ).rejects.toThrow("connection lost");
  });
});
