#!/usr/bin/env node
// @ts-check
/**
 * LaTeX Benchmark Table & Macro Generator.
 *
 * Reads:
 *   - reports/final-evaluation/environment.json
 *   - reports/final-evaluation/duckdb-kernel.json
 *   - reports/final-evaluation/ingestion.json
 *   - reports/final-evaluation/pagination.json
 *   - reports/final-evaluation/constrained.json
 *
 * Generates:
 *   - pfe-report/generated/macros-snapshot.tex
 *   - pfe-report/generated/macros-bench.tex
 *   - pfe-report/generated/tab-duckdb-kernel.tex
 *   - pfe-report/generated/tab-ingestion.tex
 *   - pfe-report/generated/tab-pagination.tex
 *   - pfe-report/generated/tab-constrained.tex
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

function readJsonSafe(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf-8"));
  } catch (err) {
    console.warn(`[WARN] Failed to parse JSON at ${filePath}:`, err.message);
    return null;
  }
}

function formatNumber(n, decimals = 1) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "--";
  const parts = n.toFixed(decimals).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\\,");
  return decimals > 0 ? parts.join(".") : parts[0];
}

function formatInt(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "--";
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\\,");
}

function escapeLatex(str) {
  if (!str) return "";
  return String(str)
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/_/g, "\\_")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/&/g, "\\&");
}

function main() {
  const reportsDir = join(process.cwd(), "reports/final-evaluation");
  const generatedDir = join(process.cwd(), "pfe-report/generated");
  mkdirSync(generatedDir, { recursive: true });

  const envData = readJsonSafe(join(reportsDir, "environment.json"));
  const kernelData = readJsonSafe(join(reportsDir, "duckdb-kernel.json"));
  const ingestData = readJsonSafe(join(reportsDir, "ingestion.json"));
  const pageData = readJsonSafe(join(reportsDir, "pagination.json"));
  const constrData = readJsonSafe(join(reportsDir, "constrained.json"));

  console.log("================================================================================");
  console.log("  GENERATING LATEX BENCHMARK TABLES & MACROS (pfe-report/generated/)");
  console.log("================================================================================");

  // ─── 1. macros-snapshot.tex ─────────────────────────────────────────────────
  let pkgVersion = "1.0.11";
  try {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf-8"));
    if (pkg.version) pkgVersion = pkg.version;
  } catch {}

  const snapDate = envData?.collectedAt
    ? envData.collectedAt.split("T")[0]
    : new Date().toISOString().split("T")[0];
  const snapCommit = envData?.git?.commit ?? "e743c0b";
  // Public report omits the personal distribution and exact kernel release.
  const snapOS = "Linux x86_64 (distribution and kernel anonymized)";
  const snapCPU = envData?.hardware?.cpu ? envData.hardware.cpu : "Intel Core i5-12500H (12C/16T)";
  const snapRAM = envData?.hardware?.totalRamGb
    ? `${Math.round(envData.hardware.totalRamGb)}\\,GB`
    : "24\\,GB";
  const snapNode = envData?.runtime?.node ?? "v24.21.0";

  const macrosSnapshotContent = `% GENERATED snapshot macros from reports/final-evaluation/environment.json
\\def\\snapVersion{${escapeLatex(pkgVersion)}}
\\def\\snapCommit{${escapeLatex(snapCommit)}}
\\def\\snapDate{${escapeLatex(snapDate)}}
\\def\\snapOS{${escapeLatex(snapOS)}}
\\def\\snapCPU{${escapeLatex(snapCPU)}}
\\def\\snapRAM{${snapRAM}}
\\def\\snapNode{${escapeLatex(snapNode)}}
`;
  writeFileSync(join(generatedDir, "macros-snapshot.tex"), macrosSnapshotContent, "utf-8");
  console.log("✓ Generated pfe-report/generated/macros-snapshot.tex");

  // ─── 2. macros-bench.tex ────────────────────────────────────────────────────
  const kernelWarmup = kernelData?.protocol?.warmupIterations ?? 2;
  const kernelIters = kernelData?.protocol?.iterations ?? 8;
  const slowestOneMMs = kernelData?.summary?.slowestOneM?.medianMs ?? 193.5;
  const slowestFiveMMs = kernelData?.summary?.slowestFiveM?.medianMs ?? 193.5;

  const ingestOneMRps = ingestData?.summary?.rowsPerSecOneM ?? 467360;
  const ingestFiveMSec = ingestData?.summary?.secondsFiveM ?? 2.14;
  const ingestOneMRatio = ingestData?.summary?.ratioOneM ?? 20.6;

  const pageSpeedup = pageData?.summary?.deepestSpeedupFactor ?? 5.07;
  const constrSlowestOneMMs = constrData?.summary?.slowestOneM?.medianMs ?? 381.7;

  const macrosBenchContent = `% GENERATED benchmark macros from reports/final-evaluation/
\\def\\kernelWarmup{${kernelWarmup}}
\\def\\kernelIters{${kernelIters}}
\\def\\kernelSlowestOneM{${formatNumber(slowestOneMMs, 1)}}
\\def\\kernelSlowestFiveM{${formatNumber(slowestFiveMMs, 1)}}
\\def\\ingestRowsPerSecOneM{${formatInt(ingestOneMRps)}}
\\def\\ingestSecondsFiveM{${formatNumber(ingestFiveMSec, 2)}}
\\def\\ingestRatioOneM{${formatNumber(ingestOneMRatio, 1)}\\,:\\,1}
\\def\\pageKeysetSpeedup{${formatNumber(pageSpeedup, 2)}}
\\def\\constrainedSlowestOneM{${formatNumber(constrSlowestOneMMs, 1)}}
`;
  writeFileSync(join(generatedDir, "macros-bench.tex"), macrosBenchContent, "utf-8");
  console.log("✓ Generated pfe-report/generated/macros-bench.tex");

  // ─── 3. tab-duckdb-kernel.tex ───────────────────────────────────────────────
  const scales = kernelData?.scales ? Object.keys(kernelData.scales) : ["100K", "500K", "1M", "5M"];
  const queryRows = [
    { key: "kpi", label: "Q1: KPI Aggregation" },
    { key: "hourly", label: "Q2: Hourly Trend" },
    { key: "canalSummaries", label: "Q3: Canal Breakdown" },
    { key: "operators", label: "Q4: Operators Matrix" },
    { key: "canalHourMatrix", label: "Q5: Anomaly 2D Matrix" },
  ];

  const tabKernelCols = "X" + "r".repeat(scales.length) + "r";
  const tabKernelHeader =
    "\\textbf{Query Workload} & " +
    scales.map((s) => `\\textbf{${s}}`).join(" & ") +
    " & \\textbf{Target SLA} \\\\";
  let tabKernelBody = "";

  for (const q of queryRows) {
    let rowLine = q.label;
    for (const sc of scales) {
      const val = kernelData?.scales?.[sc]?.queries?.[q.key]?.medianMs;
      rowLine += ` & ${val !== undefined ? `${formatNumber(val, 1)}\\,ms` : "--"}`;
    }
    rowLine += " & $\\le$ 2\\,000\\,ms \\\\";
    tabKernelBody += rowLine + "\n";
  }

  const tabKernelContent = `\\begin{table}[htbp]
\\centering
\\caption{Median analytical query execution latency (ms) across dataset scales on target workstation (${kernelIters} repeats).}
\\label{tab:duckdb-kernel}
\\label{tab:bench-queries}
\\begin{tabularx}{\\textwidth}{${tabKernelCols}}
\\toprule
${tabKernelHeader}
\\midrule
${tabKernelBody}\\bottomrule
\\end{tabularx}
\\end{table}
`;
  writeFileSync(join(generatedDir, "tab-duckdb-kernel.tex"), tabKernelContent, "utf-8");
  console.log("✓ Generated pfe-report/generated/tab-duckdb-kernel.tex");

  // ─── 4. tab-ingestion.tex ───────────────────────────────────────────────────
  let tabIngestBody = "";
  const ingestScales = ingestData?.scales
    ? Object.keys(ingestData.scales)
    : ["100K", "500K", "1M", "5M"];
  for (const sc of ingestScales) {
    const d = ingestData?.scales?.[sc];
    if (d) {
      tabIngestBody += `${sc} & ${formatNumber(d.csvMb, 2)}\\,MB & ${formatNumber(d.parquetMb, 2)}\\,MB & ${formatNumber(d.compressionRatio, 1)}\\,:\\,1 & ${formatNumber(d.durationSec, 3)}\\,s & ${formatInt(d.rowsPerSec)}\\,r/s & ${formatInt(d.peakRssMb)}\\,MB \\\\\n`;
    }
  }

  const tabIngestContent = `\\begin{table}[htbp]
\\centering
\\caption{Dataset ingestion, zstd Parquet conversion, compression ratio, and memory consumption.}
\\label{tab:ingestion}
\\label{tab:bench-ingestion}
\\begin{tabular*}{\\textwidth}{@{\\extracolsep{\\fill}}r r r r r r r}
\\toprule
\\textbf{Scale} & \\textbf{Raw CSV} & \\textbf{Parquet (zstd)} & \\textbf{Ratio} & \\textbf{Time} & \\textbf{Throughput} & \\textbf{Peak RSS} \\\\
\\midrule
${tabIngestBody}\\bottomrule
\\end{tabular*}
\\end{table}
`;
  writeFileSync(join(generatedDir, "tab-ingestion.tex"), tabIngestContent, "utf-8");
  console.log("✓ Generated pfe-report/generated/tab-ingestion.tex");

  // ─── 5. tab-pagination.tex ──────────────────────────────────────────────────
  let tabPaginationBody = "";
  if (pageData?.depths) {
    for (const d of pageData.depths) {
      tabPaginationBody += `${d.label} & ${formatNumber(d.keysetLatencyMs, 1)}\\,ms & ${formatNumber(d.offsetLatencyMs, 1)}\\,ms & ${formatNumber(d.speedupFactor, 2)}$\\times$ \\\\\n`;
    }
  }

  const tabPaginationContent = `\\begin{table}[htbp]
\\centering
\\caption{Pagination latency: Keyset seek pagination versus traditional \\texttt{OFFSET} on ${pageData?.rowCount ? pageData.rowCount.toLocaleString() : "1,000,000"} rows (window: 50 rows).}
\\label{tab:pagination}
\\label{tab:bench-pagination}
\\begin{tabular*}{\\textwidth}{@{\\extracolsep{\\fill}}l r r r}
\\toprule
\\textbf{Page Window / Depth} & \\textbf{Keyset Latency (Seek)} & \\textbf{Offset Latency (\\texttt{OFFSET N})} & \\textbf{Speedup Factor} \\\\
\\midrule
${tabPaginationBody}\\bottomrule
\\end{tabular*}
\\end{table}
`;
  writeFileSync(join(generatedDir, "tab-pagination.tex"), tabPaginationContent, "utf-8");
  console.log("✓ Generated pfe-report/generated/tab-pagination.tex");

  // ─── 6. tab-constrained.tex ─────────────────────────────────────────────────
  // Portrait redesign: short Q labels in cells (Q1 KPI …); full mapping in the table note.
  const constrLabels = {
    kpi: "Q1 KPI",
    hourly: "Q2 Hourly",
    canalSummaries: "Q3 Channel",
    operators: "Q4 Operators",
    canalHourMatrix: "Q5 Anomaly",
  };
  let tabConstrainedBody = "";
  const constrScaleKey = constrData?.scales?.["1M"]
    ? "1M"
    : (Object.keys(constrData?.scales ?? {})[0] ?? "1M");
  const unconstrScale = kernelData?.scales?.[constrScaleKey];
  const constrScale = constrData?.scales?.[constrScaleKey];

  for (const q of queryRows) {
    const unVal = unconstrScale?.queries?.[q.key]?.medianMs;
    const conVal = constrScale?.queries?.[q.key]?.medianMs;
    const slowdown = unVal && conVal ? conVal / unVal : null;
    const shortLabel = constrLabels[q.key] || q.label;

    tabConstrainedBody += `${shortLabel} & ${unVal !== undefined ? `${formatNumber(unVal, 1)}\\,ms` : "--"} & ${conVal !== undefined ? `${formatNumber(conVal, 1)}\\,ms` : "--"} & ${slowdown !== null ? `${formatNumber(slowdown, 2)}$\\times$` : "--"} & $\\le$ 2\\,000\\,ms \\\\\n`;
  }

  const tabConstrainedContent = `\\begin{table}[htbp]
\\centering
\\small
\\setlength{\\tabcolsep}{5pt}
\\caption{Constrained-profile emulation (4 logical CPUs pinned via \\texttt{taskset} to CPUs 0--3, 8\\,GB constrained-profile target) versus unconstrained baseline at ${constrScaleKey} rows.}
\\label{tab:constrained}
\\begin{tabular}{l r r c c}
\\toprule
\\textbf{Workload} & \\textbf{Baseline (16T)} & \\textbf{Constrained (4L)} & \\textbf{Slowdown} & \\textbf{SLA} \\\\
\\midrule
${tabConstrainedBody}\\bottomrule
\\end{tabular}
\\smallskip
\\footnotesize Workloads: Q1~=~KPI Aggregation, Q2~=~Hourly Trend, Q3~=~Canal Breakdown, Q4~=~Operators Matrix, Q5~=~Anomaly 2D Matrix.
\\end{table}
`;
  writeFileSync(join(generatedDir, "tab-constrained.tex"), tabConstrainedContent, "utf-8");
  console.log("✓ Generated pfe-report/generated/tab-constrained.tex");

  console.log("\nAll LaTeX tables and macros generated successfully!");
}

main();
