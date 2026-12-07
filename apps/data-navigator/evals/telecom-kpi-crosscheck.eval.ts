/**
 * Independent KPI cross-check on fully synthetic invented rows (no company data).
 *
 * Path under test: the application's real SQL builders — statusNorm() from
 * packages/telecom/src/domain/sql.ts plus transactionHourExpr()/transactionDayExpr()
 * from packages/telecom/src/domain/queries.ts — executed in DuckDB.
 *
 * Independent reference: hand-derived expected counts/rates/sums per status category
 * and per hour/day bucket, verified beforehand with an independent Python-stdlib
 * computation over the same 12-row scenario list (see docs/external-benchmarks).
 * Canal classification is NOT cross-checked here; it is covered by the existing
 * deterministic channel_breakdown suite.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { transactionDayExpr, transactionHourExpr } from "@dn/telecom/domain/queries";
import { DEFAULT_MAPPING } from "@dn/telecom/domain/session-store";
import { statusNorm } from "@dn/telecom/domain/sql";
import { type DuckDBConnection, DuckDBInstance } from "@duckdb/node-api";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Fully invented spot-check rows using real spec raw codes (see status-definitions.ts).
const ROWS: Array<[string, string, number, string]> = [
  ["R01", "PST", 100.0, "2026-03-01 08:10:00"],
  ["R02", "PST1", 200.0, "2026-03-01 08:40:00"],
  ["R03", "DCL", 50.0, "2026-03-01 09:05:00"],
  ["R04", "RFD", 30.0, "2026-03-01 10:00:00"],
  ["R05", "HLD", 60.0, "2026-03-01 11:30:00"],
  ["R06", "SBM", 55.0, "2026-03-02 08:15:00"],
  ["R07", "PST2", 15.0, "2026-03-02 09:30:00"],
  ["R08", "DCT", 25.0, "2026-03-02 10:30:00"],
  ["R09", "RFD3", 65.0, "2026-03-02 10:45:00"],
  ["R10", "DBT", 35.0, "2026-03-02 11:00:00"],
  ["R11", "XXX", 45.0, "2026-03-02 12:00:00"],
  ["R12", "PST9", 110.0, "2026-03-03 00:05:00"],
];

// Python-stdlib-verified expectations (counts, sums, rates, buckets).
const EXPECTED_COUNTS: Record<string, number> = {
  SUCCESS: 4,
  DECLINED: 2,
  REFUND: 2,
  INSTANCE: 2,
  SUBMITTED: 1,
  OTHER: 1,
};
const EXPECTED_SUMS: Record<string, number> = {
  SUCCESS: 425,
  DECLINED: 75,
  REFUND: 95,
  INSTANCE: 95,
  SUBMITTED: 55,
  OTHER: 45,
};
const EXPECTED_TOTAL = 12;
const EXPECTED_REVENUE = 790;
const EXPECTED_HOURLY: Record<string, [number, number]> = {
  "0": [1, 110],
  "8": [3, 355],
  "9": [2, 65],
  "10": [3, 120],
  "11": [2, 95],
  "12": [1, 45],
};
const EXPECTED_DAILY: Record<string, [number, number]> = {
  "2026-03-01": [5, 440],
  "2026-03-02": [6, 240],
  "2026-03-03": [1, 110],
};

let instance: DuckDBInstance | null = null;
let conn: DuckDBConnection | null = null;

async function all(sql: string): Promise<Record<string, unknown>[]> {
  const res = await conn!.runAndReadAll(sql);
  return res.getRowObjects() as Record<string, unknown>[];
}

describe("telecom KPI independent cross-check (synthetic spot rows)", () => {
  beforeAll(async () => {
    instance = await DuckDBInstance.create(":memory:");
    conn = await instance.connect();
    await conn.run(
      "CREATE TABLE SpotTxns (TRANSACTION_ID VARCHAR, TRANSACTION_STATUS VARCHAR, ORIGINAL_AMOUNT DOUBLE, TRANSACTION_DATE TIMESTAMP);",
    );
    const values = ROWS.map(
      ([id, st, amt, dt]) => `('${id}','${st}',${amt},TIMESTAMP '${dt}')`,
    ).join(",");
    await conn.run(`INSERT INTO SpotTxns VALUES ${values};`);
  });

  afterAll(() => {
    try {
      conn?.disconnectSync?.();
      instance?.closeSync?.();
    } catch {
      /* best-effort */
    }
  });

  it("status categories, rates and revenue match the independent reference", async () => {
    const norm = statusNorm(DEFAULT_MAPPING);
    const rows = await all(
      `SELECT ${norm} AS cat, COUNT(*) AS n, SUM(ORIGINAL_AMOUNT) AS s FROM SpotTxns GROUP BY 1;`,
    );
    const got: Record<string, { n: number; s: number }> = {};
    for (const r of rows) got[String(r.cat)] = { n: Number(r.n), s: Number(r.s) };
    const checks: Array<{ name: string; pass: boolean; got: unknown; want: unknown }> = [];
    for (const cat of Object.keys(EXPECTED_COUNTS)) {
      const n = got[cat]?.n ?? 0;
      const s = got[cat]?.s ?? 0;
      checks.push({
        name: `count:${cat}`,
        pass: n === EXPECTED_COUNTS[cat],
        got: n,
        want: EXPECTED_COUNTS[cat],
      });
      checks.push({
        name: `sum:${cat}`,
        pass: Math.abs(s - EXPECTED_SUMS[cat]) < 1e-6,
        got: s,
        want: EXPECTED_SUMS[cat],
      });
      checks.push({
        name: `rate:${cat}`,
        pass: Math.abs(n / EXPECTED_TOTAL - EXPECTED_COUNTS[cat] / EXPECTED_TOTAL) < 1e-9,
        got: n / EXPECTED_TOTAL,
        want: EXPECTED_COUNTS[cat] / EXPECTED_TOTAL,
      });
    }
    const total = await all("SELECT COUNT(*) AS n, SUM(ORIGINAL_AMOUNT) AS s FROM SpotTxns;");
    checks.push({
      name: "total_rows",
      pass: Number(total[0].n) === EXPECTED_TOTAL,
      got: Number(total[0].n),
      want: EXPECTED_TOTAL,
    });
    checks.push({
      name: "total_revenue",
      pass: Math.abs(Number(total[0].s) - EXPECTED_REVENUE) < 1e-6,
      got: Number(total[0].s),
      want: EXPECTED_REVENUE,
    });

    const hourly = await all(
      `SELECT ${transactionHourExpr("TRANSACTION_DATE")} AS h, COUNT(*) AS n, SUM(ORIGINAL_AMOUNT) AS s FROM SpotTxns GROUP BY 1 ORDER BY 1;`,
    );
    for (const r of hourly) {
      const key = String(Number(r.h));
      const want = EXPECTED_HOURLY[key];
      checks.push({
        name: `hour:${key}:n`,
        pass: want !== undefined && Number(r.n) === want[0],
        got: Number(r.n),
        want: want?.[0],
      });
      checks.push({
        name: `hour:${key}:s`,
        pass: want !== undefined && Math.abs(Number(r.s) - want[1]) < 1e-6,
        got: Number(r.s),
        want: want?.[1],
      });
    }
    checks.push({
      name: "hour:bucket_count",
      pass: hourly.length === Object.keys(EXPECTED_HOURLY).length,
      got: hourly.length,
      want: Object.keys(EXPECTED_HOURLY).length,
    });

    const daily = await all(
      `SELECT CAST(${transactionDayExpr("TRANSACTION_DATE")} AS DATE) AS d, COUNT(*) AS n, SUM(ORIGINAL_AMOUNT) AS s FROM SpotTxns GROUP BY 1 ORDER BY 1;`,
    );
    for (const r of daily) {
      const key = String(r.d).slice(0, 10);
      const want = EXPECTED_DAILY[key];
      checks.push({
        name: `day:${key}:n`,
        pass: want !== undefined && Number(r.n) === want[0],
        got: Number(r.n),
        want: want?.[0],
      });
      checks.push({
        name: `day:${key}:s`,
        pass: want !== undefined && Math.abs(Number(r.s) - want[1]) < 1e-6,
        got: Number(r.s),
        want: want?.[1],
      });
    }

    const failed = checks.filter((c) => !c.pass);
    const outDir = path.resolve(process.cwd(), "reports/external-eval");
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      path.join(outDir, "telecom-kpi-crosscheck.json"),
      JSON.stringify(
        {
          method:
            "application SQL builders (statusNorm, transactionHourExpr, transactionDayExpr) vs Python-stdlib-verified hand expectations over 12 synthetic rows",
          rows: ROWS.length,
          checks,
          passed: checks.length - failed.length,
          failed: failed.length,
          generatedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    );
    expect(failed, JSON.stringify(failed)).toEqual([]);
  });
});
