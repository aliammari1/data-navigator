#!/usr/bin/env node
// @ts-check
/**
 * Reproducible Pagination Benchmark: Keyset Seek vs Traditional OFFSET.
 *
 * Measures:
 *  - Keyset seek latency (using production DuckDB file_row_number cursor)
 *  - Traditional LIMIT 50 OFFSET N latency
 *  - Across page navigation depths on a 1M-row Parquet dataset:
 *      Page 1 (offset 0), Page 100 (offset 5k), Page 1,000 (offset 50k), Page 10,000 (offset 500k)
 *  - Speedup factor across depths
 *
 * Emits: reports/final-evaluation/pagination.json
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { DuckDBInstance } from "@duckdb/node-api";

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

const BRAND_IDS = [
  "39",
  "35",
  "61",
  "9",
  "118",
  "132",
  "149",
  "156",
  "108",
  "122",
  "56",
  "57",
  "58",
  "59",
  "8",
  "31",
  "117",
  "109",
  "95",
  "137",
  "123",
  "158",
  "98",
  "99",
  "100",
  "88",
  "89",
  "111",
  "159",
  "166",
  "163",
  "119",
  "120",
  "7",
  "42",
  "200",
  "201",
  "202",
];

const STATUS_CODES = [
  "PST",
  "PST",
  "PST",
  "PST",
  "PST1",
  "PST2",
  "PST7",
  "DCL",
  "DCT",
  "DCA",
  "PDL",
  "REJ",
  "FLD",
  "RFD",
  "RFD3",
  "HLD",
  "DBT",
  "TPP",
  "PND",
  "SBM",
];

const ACCOUNT_MSISDNS = [
  "21619444555",
  "21619777888",
  "21692507919",
  "2160000111222",
  "21619111222",
  "21699270724",
  "21692509273",
  "21693033354",
  "21698276912",
  "21692836704",
  "21692885461",
  "2160123456789",
  "21692885410",
  "21692885467",
];

const ACCOUNT_LAYER_IDS = ["12", "9", "6", "14", "5"];
const ACCOUNT_GROUP_IDS = ["152", "162", "100", "101"];
const OPERATORS = ["OP_A", "OP_B", "OP_C", "OP_D", "OP_E", ""];
const SERVICE_CLASSES = ["VOICE", "DATA", "BILL", "VOUCHER", "TRANSFER"];
const BRAND_CATEGORIES = ["RECHARGE", "PAYMENT", "TRANSFER", "GENERATION"];
const CHANNELS = ["TTCASH", "USSD", "WEB", "APP", "DISTRIBUTOR"];

function sqlPick(values) {
  const n = values.length;
  const whens = values.map((v, idx) => `WHEN ${idx} THEN '${v.replace(/'/g, "''")}'`).join(" ");
  return `(CASE (i % ${n}) ${whens} END)`;
}

async function main() {
  const isSmoke = process.argv.includes("--smoke") || process.env.DN_SMOKE === "1";
  const rowCount = Number(process.env.DN_PAGE_ROWS ?? (isSmoke ? 100_000 : 1_000_000));
  if (!Number.isSafeInteger(rowCount) || rowCount < 1)
    throw new Error("DN_PAGE_ROWS must be a positive integer");
  const pageSize = 50;

  const depths = isSmoke
    ? [
        { label: "Page 1 (offset 0)", offset: 0 },
        { label: "Page 10 (offset 500)", offset: 500 },
        { label: "Page 100 (offset 5,000)", offset: 5000 },
        { label: "Page 1,000 (offset 50,000)", offset: 50000 },
      ]
    : [
        { label: "Page 1 (offset 0)", offset: 0 },
        { label: "Page 100 (offset 5,000)", offset: 5000 },
        { label: "Page 1,000 (offset 50,000)", offset: 50000 },
        { label: "Page 10,000 (offset 500,000)", offset: 500000 },
      ];

  console.log("================================================================================");
  console.log(
    `  DATA NAVIGATOR — PAGINATION BENCHMARK (Keyset Seek vs OFFSET on ${rowCount.toLocaleString()} rows)`,
  );
  console.log("================================================================================");
  console.log(`Page size: ${pageSize} rows | Warmup: 2 runs, Measured: 5 runs`);
  console.log("--------------------------------------------------------------------------------\n");

  const tempDir = mkdtempSync(join(tmpdir(), "dn-page-bench-"));
  const pqPath = join(tempDir, `table-${rowCount}.parquet`);
  const db = await DuckDBInstance.create(":memory:");
  const conn = await db.connect();

  try {
    process.stdout.write(`Generating ${rowCount.toLocaleString()} rows deterministic Parquet... `);
    const genStart = performance.now();
    const brandSql = sqlPick(BRAND_IDS);
    const statusSql = sqlPick(STATUS_CODES);
    const acctMsisdnSql = sqlPick(ACCOUNT_MSISDNS);
    const layerSql = sqlPick(ACCOUNT_LAYER_IDS);
    const groupSql = sqlPick(ACCOUNT_GROUP_IDS);
    const operatorSql = sqlPick(OPERATORS);
    const svcSql = sqlPick(SERVICE_CLASSES);
    const catSql = sqlPick(BRAND_CATEGORIES);
    const channelSql = sqlPick(CHANNELS);

    const dateSql = `
        lpad(CAST((i % 28) + 1 AS VARCHAR), 2, '0') || '/' ||
        lpad(CAST(((i // 28) % 12) + 1 AS VARCHAR), 2, '0') || '/2025 ' ||
        lpad(CAST(i % 24 AS VARCHAR), 2, '0') || ':' ||
        lpad(CAST(i % 60 AS VARCHAR), 2, '0') || ':' ||
        lpad(CAST((i * 7) % 60 AS VARCHAR), 2, '0')`;

    const amount = (multiplier, modulus, divisor) =>
      `CAST(((i * ${multiplier}) % ${modulus}) / ${divisor}.0 AS VARCHAR)`;
    const columns = {
      ACCOUNT_ID: `'ACC_' || CAST(i % 5000 AS VARCHAR)`,
      ACCOUNT_NAME: `'Point ' || CAST(i % 5000 AS VARCHAR)`,
      ACCOUNT_MSISDN: acctMsisdnSql,
      ACCOUNT_GROUP_ID: groupSql,
      ACCOUNT_LAYER_ID: layerSql,
      CUSTOMER_MSISDN: `'216' || lpad(CAST(i % 90000 AS VARCHAR), 8, '0')`,
      CUSTOMER_NAME: `'Customer ' || CAST(i % 90000 AS VARCHAR)`,
      CUSTOMER_GROUP_NAME: `'Group ' || CAST(i % 4 AS VARCHAR)`,
      BRAND_D: brandSql,
      BRAND_NAME: `'Brand ' || ${brandSql}`,
      BRAND_CATEGORY_ID: `CAST((i % 4) + 1 AS VARCHAR)`,
      BRAND_CATEGORY_NAME: catSql,
      SERVICE_CLASS_ID: `CAST((i % 5) + 1 AS VARCHAR)`,
      SERVICE_CLASS_NAME: svcSql,
      TRANSACTION_ID: `'TX_2025_' || lpad(CAST(i AS VARCHAR), 10, '0')`,
      TRANSACTION_DATE: dateSql,
      ORIGINAL_AMOUNT: amount(13, 100000, 100),
      SOURCE_FEE_1_AMOUNT: amount(7, 100, 100),
      SOURCE_FEE_2_AMOUNT: amount(3, 50, 100),
      SOURCE_FEE_3_AMOUNT: amount(5, 25, 100),
      SOURCE_TAX_AMOUNT: amount(11, 30, 100),
      NET_DEBIT_AMOUNT_SOURCE: `CAST(((${amount(13, 100000, 100)})::DOUBLE + (${amount(7, 100, 100)})::DOUBLE) AS VARCHAR)`,
      DEST_COMM1_AMOUNT: amount(2, 40, 100),
      DEST_COMM2_AMOUNT: amount(4, 30, 100),
      DEST_COMM3_AMOUNT: amount(6, 20, 100),
      NET_CREDIT_AMOUNT: `CAST(((${amount(13, 100000, 100)})::DOUBLE - (${amount(7, 100, 100)})::DOUBLE) AS VARCHAR)`,
      REQUEST_ID: `'REQ_' || CAST(i AS VARCHAR)`,
      EXTERNAL_REFERENCE: `'EXT_' || CAST(i AS VARCHAR)`,
      REMARK: `'remark ' || ${statusSql}`,
      TRANSACTION_STATUS: statusSql,
      REQUESTER_ID: `'USER_' || CAST(i % 200 AS VARCHAR)`,
      APPROVER_ID: `'APP_' || CAST(i % 50 AS VARCHAR)`,
      REQUEST_DATE: dateSql,
      APPROVE_DATE: dateSql,
      CHANNEL: channelSql,
      BALANCE_BEFORE: amount(17, 500000, 100),
      BALANCE_AFTER: amount(19, 500000, 100),
      REFERENCE_ID: `'REF_' || CAST(i AS VARCHAR)`,
      CONFIRMATION_ID: `'CONF_' || CAST(i AS VARCHAR)`,
      SALES_PERSON: operatorSql,
      ACCOUNT_NUMBER: `'TN' || lpad(CAST(i % 100000 AS VARCHAR), 8, '0')`,
      GENERATION_TRANSACTION_ID: `'GEN_TX_' || CAST(i AS VARCHAR)`,
      GENERATION_ACCOUNT_NAME: `'GEN ' || CAST(i % 17 AS VARCHAR)`,
      GENERATION_ACCOUNT_MOBILE_NUMBER: acctMsisdnSql,
      VOUCHER_CODE: `'VCH_' || CAST(i AS VARCHAR)`,
      SERIAL_NUMBER: `'SER_' || CAST(i AS VARCHAR)`,
      EXTRA_INFO1: `'batch_' || CAST(i % 31 AS VARCHAR)`,
      EXTRA_INFO2: `'campaign_' || CAST(i % 7 AS VARCHAR)`,
      EXTRA_INFO3: `'device_' || CAST(i % 11 AS VARCHAR)`,
      EXTRA_INFO4: `'region_' || CAST(i % 4 AS VARCHAR)`,
      EXTRA_INFO5: `'source_' || CAST(i % 5 AS VARCHAR)`,
    };
    const schemaColumns = Object.keys(columns);
    if (schemaColumns.length !== 51)
      throw new Error(`Expected 51 DailyTransactions columns, got ${schemaColumns.length}`);
    await conn.run(`
      COPY (
        SELECT ${Object.entries(columns)
          .map(([name, expression]) => `${expression} AS "${name}"`)
          .join(",\n")}
        FROM range(${rowCount}) tbl(i)
      ) TO '${pqPath}' (FORMAT parquet, COMPRESSION zstd, COMPRESSION_LEVEL 1)
    `);
    const actualSchema = (
      await conn.runAndReadAll(`DESCRIBE SELECT * FROM read_parquet('${pqPath}')`)
    ).getRowObjects();
    if (actualSchema.map((row) => String(row.column_name)).join(",") !== schemaColumns.join(",")) {
      throw new Error(
        "Pagination fixture schema differs from canonical 51-column DailyTransactions order",
      );
    }
    console.log(`done in ${((performance.now() - genStart) / 1000).toFixed(2)}s\n`);

    const depthResults = [];

    for (const d of depths) {
      // Keyset SQL matching duckdb_fetch_keyset_page in
      // src-tauri/src/duckdb_engine.rs (TS builder: buildKeysetPageSQL in
      // packages/data-engine/src/pushdown.ts)
      const keysetSql = `
        SELECT * EXCLUDE (file_row_number)
        FROM (
          SELECT *, file_row_number AS rowid
          FROM read_parquet('${pqPath}', file_row_number = true)
        ) AS _kp
        WHERE rowid > ${d.offset}
        ORDER BY rowid ASC
        LIMIT ${pageSize}
      `;

      // Offset SQL matching traditional pagination
      const offsetSql = `
        SELECT *
        FROM read_parquet('${pqPath}')
        ORDER BY "TRANSACTION_ID" ASC
        LIMIT ${pageSize} OFFSET ${d.offset}
      `;

      // Warmup Keyset
      for (let w = 0; w < 2; w++) await conn.runAndReadAll(keysetSql);
      const keysetRuns = [];
      for (let r = 0; r < 5; r++) {
        const t0 = performance.now();
        await conn.runAndReadAll(keysetSql);
        keysetRuns.push(performance.now() - t0);
      }
      const keysetMed = median(keysetRuns);

      // Warmup Offset
      for (let w = 0; w < 2; w++) await conn.runAndReadAll(offsetSql);
      const offsetRuns = [];
      for (let r = 0; r < 5; r++) {
        const t0 = performance.now();
        await conn.runAndReadAll(offsetSql);
        offsetRuns.push(performance.now() - t0);
      }
      const offsetMed = median(offsetRuns);

      const speedup = offsetMed / (keysetMed || 0.001);

      console.log(
        `  ${d.label.padEnd(28)} | Keyset: ${keysetMed.toFixed(2).padStart(6)} ms | Offset: ${offsetMed.toFixed(2).padStart(6)} ms | Speedup: ${speedup.toFixed(2).padStart(5)}x`,
      );

      depthResults.push({
        label: d.label,
        offset: d.offset,
        keysetLatencyMs: Number(keysetMed.toFixed(2)),
        offsetLatencyMs: Number(offsetMed.toFixed(2)),
        speedupFactor: Number(speedup.toFixed(2)),
      });
    }

    const deepest = depthResults[depthResults.length - 1];
    const deepestSpeedup = deepest ? deepest.speedupFactor : 1.0;

    const artifact = {
      benchmark: "pagination",
      provenance: "deterministic synthetic DailyTransactions; not a measured production extract",
      schema: { columnCount: schemaColumns.length, columns: schemaColumns },
      rowCount,
      pageSize,
      timestamp: new Date().toISOString(),
      depths: depthResults,
      summary: {
        deepestSpeedupFactor: deepestSpeedup,
      },
    };

    const outPath = process.env.DN_PAGE_OUTPUT_JSON || "reports/final-evaluation/pagination.json";
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(artifact, null, 2), "utf-8");
    console.log(`\nSaved pagination benchmark artifact to: ${outPath}`);
  } finally {
    conn?.disconnectSync?.();
    db?.closeSync?.();
    rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("\n[FATAL] Pagination benchmark failed:", err);
  process.exit(1);
});
