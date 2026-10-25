/**
 * Analytical workload derived from TPC-H (NOT an official audited TPC-H result).
 *
 * Runs all 22 queries from DuckDB's official `tpch` extension
 * (https://duckdb.org/docs/current/core_extensions/tpch) at a given scale factor,
 * checks each result against the extension's bundled reference answers
 * (tpch_answers(), available for SF 0.01 / 0.1 / 1), and records warm-up +
 * repeated-measurement latencies as machine-readable JSON.
 *
 * Usage:
 *   node scripts/external-eval/tpch-derived.mjs --sf 0.1 [--reps 5] [--warmup 1]
 *   taskset -c 0-3 node scripts/external-eval/tpch-derived.mjs --sf 0.1 --tag constrained
 *
 * Reads the CPU affinity of the current process, so constrained runs executed
 * under `taskset` are recorded honestly in the output artifact.
 */

import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { DuckDBInstance } from "@duckdb/node-api";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : (process.argv[i + 1] ?? fallback);
}

const SF = Number(arg("sf", "0.1"));
const REPS = Number(arg("reps", "5"));
const WARMUP = Number(arg("warmup", "1"));
const TAG = String(arg("tag", "baseline"));

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function serialize(rows) {
  if (rows.length === 0) return "";
  const cols = Object.keys(rows[0]);
  const line = (r) => cols.map((c) => String(r[c])).join("|");
  return [cols.join("|"), ...rows.map(line)].join("\n");
}

function cellsEqual(a, b) {
  if (a === b) return true;
  const na = Number(a),
    nb = Number(b);
  if (a !== "" && b !== "" && !Number.isNaN(na) && !Number.isNaN(nb)) {
    // integers must match exactly; decimals within 1e-9 relative tolerance
    if (Number.isInteger(na) && Number.isInteger(nb)) return na === nb;
    return Math.abs(na - nb) <= 1e-9 * Math.max(1, Math.abs(na), Math.abs(nb));
  }
  return false;
}

// Value-level comparison: header aliases assigned by the driver are reported
// separately (header_alias_match) and do NOT affect the value verdict, because
// different clients name computed columns differently. Data cells compare
// numerically with exact-integer / 1e-9-relative rules, otherwise as strings.
function compareAnswers(got, want) {
  const gl = got.split("\n"),
    wl = want.split("\n");
  const gh = gl[0] ?? "",
    wh = wl[0] ?? "";
  const gb = gl.slice(1),
    wb = wl.slice(1);
  if (gb.length !== wb.length) {
    return {
      match: false,
      header_alias_match: gh === wh,
      first_diff_line: { line: 1, got: `row count ${gb.length}`, want: `row count ${wb.length}` },
    };
  }
  for (let i = 0; i < gb.length; i++) {
    const gc = gb[i].split("|"),
      wc = wb[i].split("|");
    if (gc.length !== wc.length) {
      return {
        match: false,
        header_alias_match: gh === wh,
        first_diff_line: {
          line: i + 1,
          got: `col count ${gc.length}`,
          want: `col count ${wc.length}`,
        },
      };
    }
    for (let c = 0; c < gc.length; c++) {
      if (!cellsEqual(gc[c], wc[c])) {
        return {
          match: false,
          header_alias_match: gh === wh,
          first_diff_line: { line: i + 1, got: gb[i].slice(0, 200), want: wb[i].slice(0, 200) },
        };
      }
    }
  }
  return { match: true, header_alias_match: gh === wh, first_diff_line: null };
}

function cpuAffinity() {
  try {
    const st = readFileSync("/proc/self/status", "utf8");
    const m = st.match(/Cpus_allowed_list:\s*(.+)/);
    return m ? m[1].trim() : "unknown";
  } catch {
    return "unknown (non-Linux)";
  }
}

const gitRev = (() => {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
})();

const duckdbVersion = (() => {
  try {
    return JSON.parse(
      readFileSync(
        new URL("../../node_modules/@duckdb/node-api/package.json", import.meta.url),
        "utf8",
      ),
    ).version;
  } catch {
    return "unknown";
  }
})();

const instance = await DuckDBInstance.create(":memory:");
const conn = await instance.connect();
await conn.run("LOAD tpch;");
const tGen = performance.now();
await conn.run(`CALL dbgen(sf = ${SF});`);
const genMs = performance.now() - tGen;

const counts = {};
for (const t of [
  "lineitem",
  "orders",
  "customer",
  "part",
  "supplier",
  "nation",
  "region",
  "partsupp",
]) {
  const r = await conn.runAndReadAll(`SELECT count(*) AS c FROM ${t};`);
  counts[t] = Number(r.getRowObjects()[0].c);
}

const answers = new Map();
for (const r of (
  await conn.runAndReadAll(`FROM tpch_answers() WHERE scale_factor = ${SF};`)
).getRowObjects()) {
  answers.set(Number(r.query_nr), String(r.answer).trim());
}

const queries = [];
for (let n = 1; n <= 22; n++) {
  for (let w = 0; w < WARMUP; w++) await conn.runAndReadAll(`PRAGMA tpch(${n});`);
  const lat = [];
  let lastRows = [];
  for (let i = 0; i < REPS; i++) {
    const t0 = performance.now();
    const res = await conn.runAndReadAll(`PRAGMA tpch(${n});`);
    lat.push(performance.now() - t0);
    lastRows = res.getRowObjects();
  }
  const got = serialize(lastRows).trim();
  const want = answers.get(n) ?? null;
  const verdict = want === null ? null : compareAnswers(got, want);
  queries.push({
    query_nr: n,
    row_count: lastRows.length,
    reps_ms: lat.map((x) => Number(x.toFixed(2))),
    median_ms: Number(median(lat).toFixed(2)),
    reference_available: want !== null,
    exact_match: verdict === null ? null : verdict.match && verdict.header_alias_match,
    value_match: verdict === null ? null : verdict.match,
    header_alias_match: verdict === null ? null : verdict.header_alias_match,
    first_diff_line: verdict === null ? null : verdict.first_diff_line,
  });
  console.log(
    `Q${String(n).padStart(2)} rows=${String(lastRows.length).padStart(6)} median=${median(lat).toFixed(1).padStart(9)} ms value_match=${verdict === null ? "n/a" : verdict.match}`,
  );
}

const out = {
  benchmark:
    "analytical workload derived from TPC-H (DuckDB tpch extension; NOT an official audited TPC-H result)",
  disclaimer:
    "Fixed bind parameters per DuckDB docs; generated data differs slightly from the official TPC-H spec. No comparison against official TPC leaderboard results.",
  timestamp_utc: new Date().toISOString(),
  git_rev: gitRev,
  tag: TAG,
  scale_factor: SF,
  warmup: WARMUP,
  reps: REPS,
  environment: {
    os: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpu_model: os.cpus()[0]?.model ?? "unknown",
    cpu_threads: os.cpus().length,
    cpu_affinity: cpuAffinity(),
    total_ram_gb: Number((os.totalmem() / 2 ** 30).toFixed(1)),
    node: process.version,
    duckdb_node_api: duckdbVersion,
  },
  dbgen_ms: Number(genMs.toFixed(0)),
  table_counts: counts,
  queries,
};

const dir = path.resolve("reports/external-eval");
mkdirSync(dir, { recursive: true });
const file = path.join(dir, `tpch-derived-sf${SF}-${TAG}.json`);
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(`wrote ${file}`);
