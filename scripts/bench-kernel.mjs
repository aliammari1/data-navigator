#!/usr/bin/env node
// @ts-check
/**
 * Analytical-Kernel Benchmark (Native DuckDB in-memory).
 *
 * Runs the real telecom report SQL query workload over deterministically-generated
 * DailyTransactions table generated via DuckDB SQL range(N).
 *
 * Evaluates scales: 100K, 500K, 1M, 5M rows (or --smoke: 10K, 50K, 100K).
 * Protocol: 2 warmup iterations + 8 measured iterations.
 *
 * Modes:
 *   Normal: writes reports/final-evaluation/duckdb-kernel.json
 *   Constrained (--constrained): writes reports/final-evaluation/constrained.json
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { performance } from "node:perf_hooks";
import { DuckDBInstance } from "@duckdb/node-api";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function mean(arr) {
  return arr.reduce((a, b) => a + b, 0) / (arr.length || 1);
}

// ─── Deterministic Value Pickers (SQL Case Expressions) ───────────────────────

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

// ─── Table Generator ──────────────────────────────────────────────────────────

const TABLE = "DailyTransactions";
let schemaColumns = [];

async function buildTable(conn, rows) {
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
  schemaColumns = Object.keys(columns);
  if (schemaColumns.length !== 51)
    throw new Error(`Expected 51 columns, got ${schemaColumns.length}`);
  await conn.run(`DROP TABLE IF EXISTS "${TABLE}"`);
  await conn.run(`CREATE TABLE "${TABLE}" AS SELECT ${Object.entries(columns)
    .map(([name, expression]) => `${expression} AS "${name}"`)
    .join(",\n")}
    FROM range(${rows}) tbl(i)`);
  const schema = (await conn.runAndReadAll(`DESCRIBE "${TABLE}"`)).getRowObjects();
  if (schema.map((row) => String(row.column_name)).join(",") !== schemaColumns.join(",")) {
    throw new Error("Generated DailyTransactions schema mismatch");
  }
}

// ─── SQL Queries (Inlined from app builders) ───────────────────────────────────

const SN = `CASE
  WHEN UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('PST', 'PST1', 'PST2', 'PST7') THEN 'SUCCESS'
  WHEN UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('DCL', 'DCT', 'DCA', 'PDL', 'REJ', 'FLD') THEN 'DECLINED'
  WHEN UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('RFD', 'RFD3') THEN 'REFUND'
  WHEN UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('HLD', 'DBT', 'TPP', 'PND') THEN 'INSTANCE'
  WHEN UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) = 'SBM' THEN 'SUBMITTED'
  ELSE 'OTHER'
END`;

const CANAL = `CASE
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 98) OR (TRY_CAST("BRAND_D" AS INT) = 99) OR (TRY_CAST("BRAND_D" AS INT) = 100)) THEN 'Voucher For Payment'
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 88) OR (TRY_CAST("BRAND_D" AS INT) = 89) OR (TRY_CAST("BRAND_D" AS INT) = 111) OR (TRY_CAST("BRAND_D" AS INT) = 159)) THEN 'Credit Transfer'
  WHEN ((TRY_CAST("BRAND_D" AS INT) IN (119, 120)) OR (TRY_CAST("BRAND_D" AS INT) IN (133, 134)) OR (TRY_CAST("BRAND_D" AS INT) IN (150, 151)) OR (TRY_CAST("BRAND_D" AS INT) = 160) OR (TRY_CAST("BRAND_D" AS INT) IN (107, 115) AND TRIM(CAST("ACCOUNT_MSISDN" AS VARCHAR)) = '21693033354') OR (TRY_CAST("BRAND_D" AS INT) = 166) OR (TRY_CAST("BRAND_D" AS INT) = 163)) THEN 'Voucher Convergent Management'
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 39 AND TRIM(CAST("ACCOUNT_MSISDN" AS VARCHAR)) = '21619444555') OR (TRY_CAST("BRAND_D" AS INT) = 39 AND TRIM(CAST("ACCOUNT_MSISDN" AS VARCHAR)) = '21619777888') OR (TRY_CAST("BRAND_D" AS INT) = 39 AND TRIM(CAST("ACCOUNT_MSISDN" AS VARCHAR)) = '21692507919') OR (TRY_CAST("BRAND_D" AS INT) = 35 AND TRY_CAST("ACCOUNT_LAYER_ID" AS INT) = 14 AND TRY_CAST("ACCOUNT_GROUP_ID" AS INT) = 152)) THEN 'Bill Payment'
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 61 AND TRY_CAST("ACCOUNT_LAYER_ID" AS INT) = 12) OR (TRY_CAST("BRAND_D" AS INT) = 61 AND TRY_CAST("ACCOUNT_LAYER_ID" AS INT) = 9) OR (TRY_CAST("BRAND_D" AS INT) = 61 AND TRY_CAST("ACCOUNT_LAYER_ID" AS INT) = 6) OR (TRY_CAST("BRAND_D" AS INT) = 9 AND TRY_CAST("ACCOUNT_LAYER_ID" AS INT) = 14) OR (TRY_CAST("BRAND_D" AS INT) = 118) OR (TRY_CAST("BRAND_D" AS INT) = 132) OR (TRY_CAST("BRAND_D" AS INT) = 149) OR (TRY_CAST("BRAND_D" AS INT) = 156)) THEN 'Fixed by TTCASH'
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 108) OR (TRY_CAST("BRAND_D" AS INT) = 122) OR (TRY_CAST("BRAND_D" AS INT) = 136) OR (TRY_CAST("BRAND_D" AS INT) = 162)) THEN 'Fixed by Voucher'
  WHEN ((TRY_CAST("BRAND_D" AS INT) IN (56, 57, 58, 59)) OR (TRY_CAST("BRAND_D" AS INT) IN (8, 31)) OR (TRY_CAST("BRAND_D" AS INT) = 117) OR (TRY_CAST("BRAND_D" AS INT) = 131) OR (TRY_CAST("BRAND_D" AS INT) IN (42, 43, 44, 45, 46, 47))) THEN 'Mobile by TTCASH'
  WHEN (TRY_CAST("BRAND_D" AS INT) = 158) THEN 'Data by Voucher'
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 95) OR (TRY_CAST("BRAND_D" AS INT) = 137) OR (TRY_CAST("BRAND_D" AS INT) = 123)) THEN 'Internet Sabba'
  WHEN ((TRY_CAST("BRAND_D" AS INT) = 109) OR (TRY_CAST("BRAND_D" AS INT) = 121) OR (TRY_CAST("BRAND_D" AS INT) = 135) OR (TRY_CAST("BRAND_D" AS INT) = 161)) THEN 'Mobile by Voucher'
  ELSE 'Other'
END`;

const HR = `TRY_CAST(SPLIT_PART(SPLIT_PART(CAST("TRANSACTION_DATE" AS VARCHAR),' ',2),':',1) AS INTEGER)`;
const DAY_EXPR = `TRY_CAST(TRY_STRPTIME(SPLIT_PART(CAST("TRANSACTION_DATE" AS VARCHAR),' ',1),'%d/%m/%Y') AS DATE)`;

const QUERIES = {
  kpi: {
    label: "Q1: KPI Aggregation",
    sql: `
      WITH base AS (
        SELECT ${SN} AS _status,
               TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE) AS _amt,
               CAST("CUSTOMER_MSISDN" AS VARCHAR) AS _id,
               CAST("TRANSACTION_STATUS" AS VARCHAR) AS _ec,
               ${HR} AS _hr
        FROM "${TABLE}"
      )
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE _status='SUCCESS')  AS success_count,
        COUNT(*) FILTER (WHERE _status='DECLINED') AS declined_count,
        COUNT(*) FILTER (WHERE _status='REFUND')   AS refund_count,
        COUNT(*) FILTER (WHERE _status='INSTANCE') AS instance_count,
        COUNT(*) FILTER (WHERE _status='SUBMITTED')AS submitted_count,
        ROUND(COUNT(*) FILTER (WHERE _status='SUCCESS')*100.0/NULLIF(COUNT(*),0),2) AS success_rate,
        ROUND(SUM(_amt),3) AS total_amount,
        ROUND(AVG(_amt),3) AS avg_amount,
        APPROX_COUNT_DISTINCT(_id) AS unique_customers,
        MODE(_hr) AS peak_hour,
        MODE(_ec) AS top_error
      FROM base
    `,
  },
  hourly: {
    label: "Q2: Hourly Trend",
    sql: `
      SELECT ${HR} AS hour,
             COUNT(*) AS total,
             COUNT(*) FILTER (WHERE ${SN}='SUCCESS')  AS success,
             COUNT(*) FILTER (WHERE ${SN}='DECLINED') AS declined,
             ROUND(SUM(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)),3) AS amount
      FROM "${TABLE}"
      WHERE ${HR} BETWEEN 0 AND 23
      GROUP BY 1 ORDER BY 1
    `,
  },
  canalSummaries: {
    label: "Q3: Canal Breakdown",
    sql: `
      SELECT
        ${CANAL} AS canal_group,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${SN}='SUCCESS')   AS success,
        COUNT(*) FILTER (WHERE ${SN}='DECLINED')  AS declined,
        COUNT(*) FILTER (WHERE ${SN}='REFUND')    AS refund,
        COUNT(*) FILTER (WHERE ${SN}='INSTANCE')  AS instance,
        COUNT(*) FILTER (WHERE ${SN}='SUBMITTED') AS submitted,
        ROUND(SUM(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)),3)  AS amount,
        ROUND(AVG(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)),3)  AS avg_amount
      FROM "${TABLE}"
      GROUP BY 1 ORDER BY 2 DESC
    `,
  },
  operators: {
    label: "Q4: Operators Matrix",
    sql: `
      SELECT
        COALESCE(CAST("SALES_PERSON" AS VARCHAR),'Inconnu') AS operator,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${SN}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)),3) AS amount
      FROM "${TABLE}"
      WHERE "SALES_PERSON" IS NOT NULL AND CAST("SALES_PERSON" AS VARCHAR) <> ''
      GROUP BY 1 ORDER BY 2 DESC LIMIT 50
    `,
  },
  canalHourMatrix: {
    label: "Q5: Anomaly 2D Matrix",
    sql: `
      SELECT ${CANAL} AS canal, ${HR} AS hour,
             COUNT(*) AS total,
             COUNT(*) FILTER (WHERE ${SN}='SUCCESS') AS success
      FROM "${TABLE}"
      WHERE ${HR} BETWEEN 0 AND 23 AND ${CANAL} != 'Other'
      GROUP BY 1, 2 ORDER BY 1, 2
    `,
  },
  regions: {
    label: "Regional Breakdown",
    sql: `
      SELECT
        COALESCE(CAST("ACCOUNT_GROUP_ID" AS VARCHAR),'Inconnu') AS region,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${SN}='SUCCESS') AS success,
        ROUND(SUM(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)),3) AS amount
      FROM "${TABLE}"
      WHERE "ACCOUNT_GROUP_ID" IS NOT NULL AND CAST("ACCOUNT_GROUP_ID" AS VARCHAR) NOT IN ('','NULL')
      GROUP BY 1 ORDER BY 2 DESC LIMIT 20
    `,
  },
  dailyTrend: {
    label: "Daily Trend",
    sql: `
      SELECT CAST(${DAY_EXPR} AS VARCHAR) AS day,
             COUNT(*) AS total,
             COUNT(*) FILTER (WHERE ${SN}='SUCCESS')  AS success,
             COUNT(*) FILTER (WHERE ${SN}='DECLINED') AS declined,
             ROUND(SUM(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)),3) AS amount
      FROM "${TABLE}"
      WHERE ${DAY_EXPR} IS NOT NULL
      GROUP BY 1 ORDER BY 1
    `,
  },
  periodKpi: {
    label: "Period KPI",
    sql: `
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('PST','PST1','PST2','PST7')) AS success,
        COUNT(*) FILTER (WHERE UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('DCL','DCT','DCA','PDL','REJ','FLD')) AS declined,
        COUNT(*) FILTER (WHERE UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('RFD','RFD3')) AS refund,
        COUNT(*) FILTER (WHERE UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('HLD','DBT','TPP','PND')) AS instance,
        ROUND(SUM(TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE)) FILTER (WHERE UPPER(TRIM(CAST("TRANSACTION_STATUS" AS VARCHAR))) IN ('PST','PST1','PST2','PST7')),3) AS amount,
        APPROX_COUNT_DISTINCT(CAST("CUSTOMER_MSISDN" AS VARCHAR)) AS unique_customers
      FROM "${TABLE}"
      WHERE ${DAY_EXPR} >= DATE '2025-03-01' AND ${DAY_EXPR} <= DATE '2025-09-30'
    `,
  },
  rawGridPage: {
    label: "Raw Grid Page (hot path)",
    sql: `
      SELECT * FROM "${TABLE}"
      WHERE ${SN} = 'SUCCESS'
        AND TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE) >= 100
      ORDER BY "TRANSACTION_DATE" DESC
      LIMIT 50 OFFSET 1000
    `,
  },
  rawGridCount: {
    label: "Raw Grid Filtered Count",
    sql: `
      SELECT COUNT(*) AS cnt FROM "${TABLE}"
      WHERE ${SN} = 'SUCCESS'
        AND TRY_CAST("ORIGINAL_AMOUNT" AS DOUBLE) >= 100
    `,
  },
};

// ─── Main Runner ──────────────────────────────────────────────────────────────

async function main() {
  const isSmoke = process.argv.includes("--smoke") || process.env.DN_SMOKE === "1";
  const isConstrained =
    process.argv.includes("--constrained") || process.env.DN_CONSTRAINED === "1";

  const defaultTiers = isSmoke
    ? [10_000, 50_000, 100_000]
    : isConstrained
      ? [100_000, 1_000_000]
      : [100_000, 500_000, 1_000_000, 5_000_000];

  const scaleEnv = process.env.DN_BENCH_SCALES;
  const tiers = scaleEnv
    ? scaleEnv
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    : defaultTiers;

  const WARMUP_RUNS = 2;
  const MEASURED_RUNS = 8;

  console.log("================================================================================");
  console.log(
    `  DATA NAVIGATOR — DUCKDB ANALYTICAL KERNEL BENCHMARK ${isConstrained ? "(CONSTRAINED FLAG; NO LIMITS ENFORCED)" : "(NATIVE IN-MEMORY)"}`,
  );
  console.log("================================================================================");
  console.log(`Tiers: ${tiers.map((t) => t.toLocaleString()).join(", ")} rows`);
  console.log(
    `Protocol: ${WARMUP_RUNS} warmup runs + ${MEASURED_RUNS} measured iterations per query`,
  );
  if (isConstrained) {
    console.log(
      "Constrained flag is descriptive only: no CPU affinity or process memory ceiling is enforced here",
    );
  }
  console.log("--------------------------------------------------------------------------------\n");

  const db = await DuckDBInstance.create(":memory:");
  const conn = await db.connect();

  const resultsByScale = {};

  try {
    for (const rowCount of tiers) {
      const scaleLabel =
        rowCount >= 1_000_000 ? `${rowCount / 1_000_000}M` : `${rowCount / 1_000}K`;

      process.stdout.write(
        `\n[${scaleLabel.padEnd(4)}] Initializing in-memory table (${rowCount.toLocaleString()} rows)... `,
      );
      const tInit = performance.now();
      await buildTable(conn, rowCount);
      console.log(`done in ${((performance.now() - tInit) / 1000).toFixed(2)}s`);

      const scaleQueries = {};

      for (const [key, q] of Object.entries(QUERIES)) {
        // Warmup
        for (let w = 0; w < WARMUP_RUNS; w++) {
          await conn.runAndReadAll(q.sql);
        }

        // Measured
        const runTimes = [];
        for (let m = 0; m < MEASURED_RUNS; m++) {
          const t0 = performance.now();
          await conn.runAndReadAll(q.sql);
          runTimes.push(performance.now() - t0);
        }

        const med = median(runTimes);
        const avg = mean(runTimes);
        const minVal = Math.min(...runTimes);
        const maxVal = Math.max(...runTimes);

        scaleQueries[key] = {
          name: q.label,
          medianMs: Number(med.toFixed(2)),
          meanMs: Number(avg.toFixed(2)),
          minMs: Number(minVal.toFixed(2)),
          maxMs: Number(maxVal.toFixed(2)),
          runs: runTimes.map((r) => Number(r.toFixed(2))),
        };

        console.log(
          `  ${q.label.padEnd(28)} median: ${med.toFixed(2).padStart(7)} ms | min: ${minVal.toFixed(2).padStart(7)} ms | max: ${maxVal.toFixed(2).padStart(7)} ms`,
        );
      }

      resultsByScale[scaleLabel] = {
        rows: rowCount,
        queries: scaleQueries,
      };
    }

    // Summary calculations
    const oneM = resultsByScale["1M"] ?? null;
    const fiveM = resultsByScale["5M"] ?? null;

    // Slowest query among core queries (kpi, hourly, canalSummaries, operators, canalHourMatrix)
    const coreKeys = ["kpi", "hourly", "canalSummaries", "operators", "canalHourMatrix"];
    let slowestOneM = null;
    let slowestFiveM = null;

    if (oneM?.queries) {
      for (const k of coreKeys) {
        if (oneM.queries[k] && (!slowestOneM || oneM.queries[k].medianMs > slowestOneM.medianMs)) {
          slowestOneM = { query: k, medianMs: oneM.queries[k].medianMs };
        }
      }
    }

    if (fiveM?.queries) {
      for (const k of coreKeys) {
        if (
          fiveM.queries[k] &&
          (!slowestFiveM || fiveM.queries[k].medianMs > slowestFiveM.medianMs)
        ) {
          slowestFiveM = { query: k, medianMs: fiveM.queries[k].medianMs };
        }
      }
    }

    const artifact = {
      benchmark: isConstrained ? "constrained-emulation" : "duckdb-kernel",
      provenance: "deterministic synthetic DailyTransactions; not a measured production extract",
      schema: { columnCount: schemaColumns.length, columns: schemaColumns },
      isConstrained,
      constraints: { enforced: false, cpuAffinity: null, processMemoryCeilingBytes: null },
      protocol: {
        warmupIterations: WARMUP_RUNS,
        iterations: MEASURED_RUNS,
      },
      timestamp: new Date().toISOString(),
      scales: resultsByScale,
      summary: {
        slowestOneM,
        slowestFiveM,
      },
    };

    const outPath = isConstrained
      ? process.env.DN_CONSTRAINED_OUTPUT_JSON || "reports/final-evaluation/constrained.json"
      : process.env.DN_KERNEL_OUTPUT_JSON || "reports/final-evaluation/duckdb-kernel.json";

    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(artifact, null, 2), "utf-8");
    console.log(`\nSaved benchmark artifact to: ${outPath}`);
  } finally {
    conn?.disconnectSync?.();
    db?.closeSync?.();
  }
}

main().catch((err) => {
  console.error("\n[FATAL] DuckDB kernel benchmark failed:", err);
  process.exit(1);
});
