#!/usr/bin/env node
// @ts-check
/**
 * Reproducible Ingestion Benchmark: CSV -> zstd Parquet.
 *
 * Measures:
 *  - Raw CSV generation size
 *  - Conversion duration to zstd Parquet (level 1) using production COPY options
 *  - Parquet on-disk footprint & compression ratio
 *  - Throughput (rows/second) & Peak RSS memory
 *  - Sanity check: strictly monotonic CSV & Parquet scaling across tiers
 *
 * Emits: reports/final-evaluation/ingestion.json
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { DuckDBInstance } from "@duckdb/node-api";

// ─── Deterministic Schema Generators (matching kernel bench) ─────────────────

const BRAND_IDS = [
  39, 35, 61, 9, 118, 132, 149, 156, 108, 122, 56, 57, 58, 59, 8, 31, 117, 109, 95, 137, 123, 158,
  98, 99, 100, 88, 89, 111, 159, 166, 163, 119, 120, 7, 42, 200, 201, 202,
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

const ACCOUNT_LAYER_IDS = [12, 9, 6, 14, 5];
const ACCOUNT_GROUP_IDS = [152, 162, 100, 101];
const OPERATORS = ["OP_A", "OP_B", "OP_C", "OP_D", "OP_E", ""];
const SERVICE_CLASSES = ["VOICE", "DATA", "BILL", "VOUCHER", "TRANSFER"];
const BRAND_CATEGORIES = ["RECHARGE", "PAYMENT", "TRANSFER", "GENERATION"];
const CHANNELS = ["TTCASH", "USSD", "WEB", "APP", "DISTRIBUTOR"];

function pick(arr, i) {
  return arr[i % arr.length];
}

function txnDate(i) {
  const day = (i % 28) + 1;
  const month = (Math.trunc(i / 28) % 12) + 1;
  const hour = i % 24;
  const minute = i % 60;
  const second = (i * 7) % 60;
  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const hh = String(hour).padStart(2, "0");
  const mi = String(minute).padStart(2, "0");
  const ss = String(second).padStart(2, "0");
  return `${dd}/${mm}/2025 ${hh}:${mi}:${ss}`;
}

const CSV_HEADER = `${[
  "ACCOUNT_ID",
  "ACCOUNT_NAME",
  "ACCOUNT_MSISDN",
  "ACCOUNT_GROUP_ID",
  "ACCOUNT_LAYER_ID",
  "CUSTOMER_MSISDN",
  "CUSTOMER_NAME",
  "CUSTOMER_GROUP_NAME",
  "BRAND_D",
  "BRAND_NAME",
  "BRAND_CATEGORY_ID",
  "BRAND_CATEGORY_NAME",
  "SERVICE_CLASS_ID",
  "SERVICE_CLASS_NAME",
  "TRANSACTION_ID",
  "TRANSACTION_DATE",
  "ORIGINAL_AMOUNT",
  "SOURCE_FEE_1_AMOUNT",
  "SOURCE_FEE_2_AMOUNT",
  "SOURCE_FEE_3_AMOUNT",
  "SOURCE_TAX_AMOUNT",
  "NET_DEBIT_AMOUNT_SOURCE",
  "DEST_COMM1_AMOUNT",
  "DEST_COMM2_AMOUNT",
  "DEST_COMM3_AMOUNT",
  "NET_CREDIT_AMOUNT",
  "REQUEST_ID",
  "EXTERNAL_REFERENCE",
  "REMARK",
  "TRANSACTION_STATUS",
  "REQUESTER_ID",
  "APPROVER_ID",
  "REQUEST_DATE",
  "APPROVE_DATE",
  "CHANNEL",
  "BALANCE_BEFORE",
  "BALANCE_AFTER",
  "REFERENCE_ID",
  "CONFIRMATION_ID",
  "SALES_PERSON",
  "ACCOUNT_NUMBER",
  "GENERATION_TRANSACTION_ID",
  "GENERATION_ACCOUNT_NAME",
  "GENERATION_ACCOUNT_MOBILE_NUMBER",
  "VOUCHER_CODE",
  "SERIAL_NUMBER",
  "EXTRA_INFO1",
  "EXTRA_INFO2",
  "EXTRA_INFO3",
  "EXTRA_INFO4",
  "EXTRA_INFO5",
].join(",")}\n`;

/**
 * Generate CSV file deterministically in chunks.
 * Every column is a pure function of row index `i`.
 */
async function generateDeterministicCsv(filePath, rowCount) {
  const fs = await import("node:fs");
  const ws = fs.createWriteStream(filePath, { highWaterMark: 1024 * 1024 });

  ws.write(CSV_HEADER);

  const CHUNK_SIZE = 50_000;
  for (let start = 0; start < rowCount; start += CHUNK_SIZE) {
    const end = Math.min(start + CHUNK_SIZE, rowCount);
    let chunk = "";
    for (let i = start; i < end; i++) {
      const bId = pick(BRAND_IDS, i);
      const st = pick(STATUS_CODES, i);
      const date = txnDate(i);
      const amt = (((i * 13) % 100000) / 100.0).toFixed(2);
      const bBefore = ((i * 17) % 500000).toFixed(2);
      const bAfter = ((i * 19) % 500000).toFixed(2);
      const custMsisdn = `216${String(i % 90000).padStart(8, "0")}`;
      const transactionId = `TX_2025_${String(i).padStart(10, "0")}`;
      const fee = (((i * 7) % 100) / 100).toFixed(2);
      const cells = [
        `ACC_${i % 5000}`,
        `Point ${i % 5000}`,
        pick(ACCOUNT_MSISDNS, i),
        pick(ACCOUNT_GROUP_IDS, i),
        pick(ACCOUNT_LAYER_IDS, i),
        custMsisdn,
        `Customer ${i % 90000}`,
        `Group ${i % 4}`,
        bId,
        `Brand ${bId}`,
        (i % 4) + 1,
        pick(BRAND_CATEGORIES, i),
        (i % 5) + 1,
        pick(SERVICE_CLASSES, i),
        transactionId,
        date,
        amt,
        fee,
        (((i * 3) % 50) / 100).toFixed(2),
        (((i * 5) % 25) / 100).toFixed(2),
        (((i * 11) % 30) / 100).toFixed(2),
        (Number(amt) + Number(fee)).toFixed(2),
        (((i * 2) % 40) / 100).toFixed(2),
        (((i * 4) % 30) / 100).toFixed(2),
        (((i * 6) % 20) / 100).toFixed(2),
        (Number(amt) - Number(fee)).toFixed(2),
        `REQ_${i}`,
        `EXT_${i}`,
        `remark ${st}`,
        st,
        `USER_${i % 200}`,
        `APP_${i % 50}`,
        date,
        date,
        pick(CHANNELS, i),
        bBefore,
        bAfter,
        `REF_${i}`,
        `CONF_${i}`,
        pick(OPERATORS, i),
        `TN${String(i % 100000).padStart(8, "0")}`,
        `GEN_TX_${i}`,
        `GEN ${i % 17}`,
        pick(ACCOUNT_MSISDNS, i),
        `VCH_${i}`,
        `SER_${i}`,
        `batch_${i % 31}`,
        `campaign_${i % 7}`,
        `device_${i % 11}`,
        `region_${i % 4}`,
        `source_${i % 5}`,
      ];
      if (cells.length !== 51)
        throw new Error(`Synthetic DailyTransactions width: ${cells.length}`);
      chunk += `${cells.join(",")}\n`;
    }
    if (!ws.write(chunk)) {
      await new Promise((resolve) => ws.once("drain", resolve));
    }
  }

  await new Promise((resolve) => ws.end(resolve));
}

// ─── Median Helper ────────────────────────────────────────────────────────────

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

// ─── Main Ingestion Benchmark ─────────────────────────────────────────────────

async function main() {
  const isSmoke = process.argv.includes("--smoke") || process.env.DN_SMOKE === "1";

  // Default target tiers from Chapter 5 / review brief: 100K, 500K, 1M, 5M (or 10K in smoke)
  const defaultTiers = isSmoke
    ? [10_000, 50_000, 100_000]
    : [100_000, 500_000, 1_000_000, 5_000_000];

  const scaleEnv = process.env.DN_BENCH_SCALES;
  const tiers = scaleEnv
    ? scaleEnv
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    : defaultTiers;

  console.log("================================================================================");
  console.log("  DATA NAVIGATOR — DETERMINISTIC INGESTION BENCHMARK (CSV -> zstd Parquet)");
  console.log("================================================================================");
  console.log(`Tiers to evaluate: ${tiers.map((t) => t.toLocaleString()).join(", ")} rows`);
  console.log("Production COPY options: FORMAT parquet, COMPRESSION zstd, COMPRESSION_LEVEL 1");
  console.log("--------------------------------------------------------------------------------\n");

  const tempDir = mkdtempSync(join(tmpdir(), "dn-ingest-bench-"));
  const db = await DuckDBInstance.create(":memory:");
  const conn = await db.connect();

  const resultsByScale = {};
  const orderedTiers = [...tiers].sort((a, b) => a - b);

  try {
    for (const rowCount of orderedTiers) {
      const scaleLabel =
        rowCount >= 1_000_000 ? `${rowCount / 1_000_000}M` : `${rowCount / 1_000}K`;
      const csvPath = join(tempDir, `daily-${scaleLabel}.csv`);
      const pqPath = join(tempDir, `daily-${scaleLabel}.parquet`);

      process.stdout.write(
        `[${scaleLabel.padEnd(4)}] Generating deterministic CSV (${rowCount.toLocaleString()} rows)... `,
      );
      const genStart = performance.now();
      await generateDeterministicCsv(csvPath, rowCount);
      const genMs = performance.now() - genStart;
      const csvBytes = statSync(csvPath).size;
      const csvMb = csvBytes / (1024 * 1024);
      console.log(`done in ${(genMs / 1000).toFixed(2)}s (${csvMb.toFixed(2)} MB)`);

      // Warmup run
      process.stdout.write(
        `[${scaleLabel.padEnd(4)}] Ingesting CSV -> zstd Parquet (1 warmup + measured)... `,
      );
      const copySql = `
        COPY (
          SELECT *
          FROM read_csv('${csvPath}', auto_detect = true, header = true, strict_mode = false, null_padding = true, sample_size = 20480, max_line_size = 10000000)
        )
        TO '${pqPath}'
        (
          FORMAT parquet,
          COMPRESSION zstd,
          COMPRESSION_LEVEL 1
        )
      `;

      // Warmup
      if (existsSync(pqPath)) rmSync(pqPath);
      await conn.run(copySql);

      // Measured runs (3 iterations for <= 1M, 2 for 5M)
      const measuredRepeats = rowCount >= 5_000_000 ? 2 : 3;
      const durations = [];
      let peakRss = 0;

      for (let r = 0; r < measuredRepeats; r++) {
        if (existsSync(pqPath)) rmSync(pqPath);
        global.gc?.();
        const startRss = process.memoryUsage().rss;
        const t0 = performance.now();
        await conn.run(copySql);
        const dur = (performance.now() - t0) / 1000; // seconds
        const endRss = process.memoryUsage().rss;
        durations.push(dur);
        peakRss = Math.max(peakRss, startRss, endRss);
      }

      // Verify Parquet row count
      const verifyReader = await conn.runAndReadAll(
        `SELECT COUNT(*) AS n FROM read_parquet('${pqPath}')`,
      );
      const actualPqRows = Number(verifyReader.getRowObjects()[0]?.n ?? 0);
      if (actualPqRows !== rowCount) {
        throw new Error(
          `Integrity check failed: expected ${rowCount} rows, got ${actualPqRows} in Parquet`,
        );
      }
      const schemaReader = await conn.runAndReadAll(
        `DESCRIBE SELECT * FROM read_parquet('${pqPath}')`,
      );
      const actualColumns = schemaReader.getRowObjects().map((row) => String(row.column_name));
      if (actualColumns.join(",") !== CSV_HEADER.trimEnd()) {
        throw new Error(`Parquet schema differs from canonical 51-column DailyTransactions order`);
      }

      const pqBytes = statSync(pqPath).size;
      const pqMb = pqBytes / (1024 * 1024);
      const medianSec = median(durations);
      const rowsPerSec = Math.round(rowCount / medianSec);
      const ratio = csvBytes / pqBytes;
      const peakRssMb = peakRss / (1024 * 1024);

      console.log(
        `median: ${medianSec.toFixed(3)}s | ${rowsPerSec.toLocaleString()} r/s | Parquet: ${pqMb.toFixed(2)} MB (ratio: ${ratio.toFixed(1)}:1) | Peak RSS: ${peakRssMb.toFixed(0)} MB`,
      );

      resultsByScale[scaleLabel] = {
        rows: rowCount,
        csvBytes,
        csvMb: Number(csvMb.toFixed(2)),
        parquetBytes: pqBytes,
        parquetMb: Number(pqMb.toFixed(2)),
        compressionRatio: Number(ratio.toFixed(2)),
        durationSec: Number(medianSec.toFixed(3)),
        durationRunsSec: durations.map((d) => Number(d.toFixed(3))),
        rowsPerSec,
        peakRssMb: Number(peakRssMb.toFixed(1)),
      };

      // Cleanup large files to avoid disk exhaustion
      rmSync(csvPath, { force: true });
      rmSync(pqPath, { force: true });
    }

    // ─── Sanity Check: Monotonic Scaling ──────────────────────────────────────
    console.log(
      "\n--------------------------------------------------------------------------------",
    );
    console.log("  SANITY CHECKS: VERIFYING MONOTONIC SCALING");
    console.log("--------------------------------------------------------------------------------");

    let prevCsv = 0;
    let prevPq = 0;
    for (const [scale, data] of Object.entries(resultsByScale)) {
      if (data.csvBytes <= prevCsv) {
        throw new Error(
          `SANITY CHECK FAILED: CSV size not strictly monotonic at scale ${scale} (${data.csvBytes} <= ${prevCsv})`,
        );
      }
      if (data.parquetBytes <= prevPq) {
        throw new Error(
          `SANITY CHECK FAILED: Parquet size not strictly monotonic at scale ${scale} (${data.parquetBytes} <= ${prevPq})`,
        );
      }
      console.log(
        `✓ Scale ${scale.padEnd(4)}: CSV = ${data.csvMb.toFixed(2).padStart(7)} MB (> ${(prevCsv / (1024 * 1024)).toFixed(2).padStart(7)} MB), Parquet = ${data.parquetMb.toFixed(2).padStart(6)} MB (> ${(prevPq / (1024 * 1024)).toFixed(2).padStart(6)} MB)`,
      );
      prevCsv = data.csvBytes;
      prevPq = data.parquetBytes;
    }
    console.log("✓ All scale tiers exhibit strictly monotonic size scaling.\n");

    // Summary macros
    const oneMTier = resultsByScale["1M"] ?? null;
    const fiveMTier = resultsByScale["5M"] ?? null;

    const artifact = {
      benchmark: "ingestion",
      provenance: "deterministic synthetic DailyTransactions; not a measured production extract",
      schema: { columnCount: 51, columns: CSV_HEADER.trimEnd().split(",") },
      codec: "zstd",
      compressionLevel: 1,
      sampleSize: 20480,
      timestamp: new Date().toISOString(),
      scales: resultsByScale,
      summary: {
        rowsPerSecOneM: oneMTier?.rowsPerSec ?? null,
        secondsFiveM: fiveMTier?.durationSec ?? null,
        ratioOneM: oneMTier?.compressionRatio ?? null,
      },
    };

    const outPath = process.env.DN_INGEST_OUTPUT_JSON || "reports/final-evaluation/ingestion.json";
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(artifact, null, 2), "utf-8");
    console.log(`Saved ingestion benchmark artifact to: ${outPath}`);
  } finally {
    conn?.disconnectSync?.();
    db?.closeSync?.();
    rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("\n[FATAL] Ingestion benchmark failed:", err);
  process.exit(1);
});
