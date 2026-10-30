#!/usr/bin/env bash
set -euo pipefail

# Ensure working directory is repo root
cd "$(dirname "$0")/../.."

REPORTS_DIR="reports/final-evaluation"
mkdir -p "$REPORTS_DIR"

echo "================================================================================"
echo "  DATA NAVIGATOR — FINAL EVALUATION BENCHMARK ORCHESTRATION"
echo "================================================================================"

# 1. Gather Machine Specs
echo "[1/5] Gathering hardware, OS, and git environment metadata..."

COMMIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "unknown")
DIRTY_COUNT=$(git status --porcelain 2>/dev/null | wc -l || echo "0")
IS_DIRTY=false
if [ "$DIRTY_COUNT" -gt 0 ]; then
  IS_DIRTY=true
fi

CPU_MODEL=$(lscpu 2>/dev/null | grep -m1 "Model name" | sed -E 's/Model name:[[:space:]]*//' || grep -m1 "model name" /proc/cpuinfo | sed -E 's/model name[[:space:]]*:[[:space:]]*//')
CPU_THREADS=$(nproc 2>/dev/null || echo "16")
CPU_CORES=$(lscpu 2>/dev/null | grep -m1 "Core(s) per socket" | awk '{print $NF}' || echo "12")
CPU_MAX_MHZ=$(lscpu 2>/dev/null | grep -m1 "CPU max MHz" | awk '{print $NF}' || echo "4500")

TOTAL_RAM_KB=$(grep MemTotal /proc/meminfo | awk '{print $2}')
TOTAL_RAM_GB=$(awk "BEGIN {printf \"%.1f\", $TOTAL_RAM_KB / 1024 / 1024}")
FREE_RAM_KB=$(grep MemAvailable /proc/meminfo | awk '{print $2}')
FREE_RAM_GB=$(awk "BEGIN {printf \"%.1f\", $FREE_RAM_KB / 1024 / 1024}")

OS_KERNEL=$(uname -r)
OS_TYPE=$(uname -s)
OS_ARCH=$(uname -m)
if [ -f /etc/os-release ]; then
  OS_PRETTY=$(grep -m1 PRETTY_NAME /etc/os-release | cut -d= -f2 | tr -d '"')
else
  OS_PRETTY="$OS_TYPE $OS_KERNEL"
fi

NODE_VER=$(node -v 2>/dev/null || echo "unknown")
PNPM_VER=$(pnpm -v 2>/dev/null || echo "unknown")
COLLECTED_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

cat <<EOF > "$REPORTS_DIR/environment.json"
{
  "collectedAt": "$COLLECTED_AT",
  "git": {
    "commit": "$COMMIT_SHA",
    "branch": "$BRANCH",
    "dirty": $IS_DIRTY
  },
  "hardware": {
    "cpu": "$CPU_MODEL",
    "physicalCores": $CPU_CORES,
    "threads": $CPU_THREADS,
    "maxMhz": $CPU_MAX_MHZ,
    "totalRamGb": $TOTAL_RAM_GB,
    "freeRamGb": $FREE_RAM_GB
  },
  "os": {
    "type": "$OS_TYPE",
    "release": "$OS_KERNEL",
    "arch": "$OS_ARCH",
    "prettyName": "$OS_PRETTY"
  },
  "runtime": {
    "node": "$NODE_VER",
    "pnpm": "$PNPM_VER",
    "duckdb": "1.5.4-r.1"
  }
}
EOF

cat <<EOF > "$REPORTS_DIR/environment.txt"
================================================================================
Data Navigator Benchmark Environment Metadata
================================================================================
Timestamp:    $COLLECTED_AT
Git Commit:   $COMMIT_SHA ($BRANCH, dirty: $IS_DIRTY)
Host OS:      $OS_PRETTY ($OS_TYPE $OS_KERNEL $OS_ARCH)
CPU Model:    $CPU_MODEL
Topology:     $CPU_CORES physical cores, $CPU_THREADS logical threads (max $CPU_MAX_MHZ MHz)
Memory:       ${TOTAL_RAM_GB} GB RAM (${FREE_RAM_GB} GB available)
Node.js:      $NODE_VER
pnpm:         $PNPM_VER
DuckDB:       @duckdb/node-api 1.5.4-r.1
================================================================================
EOF

echo "✓ Saved $REPORTS_DIR/environment.json and $REPORTS_DIR/environment.txt"

# 2. Run Kernel Benchmark
echo -e "\n[2/5] Running DuckDB in-memory analytical kernel benchmark..."
node scripts/bench-kernel.mjs "$@"

# 3. Run Ingestion Benchmark
echo -e "\n[3/5] Running dataset ingestion benchmark (CSV -> zstd Parquet)..."
node scripts/bench-ingestion.mjs "$@"

# 4. Run Pagination Benchmark
echo -e "\n[4/5] Running pagination benchmark (Keyset seek vs OFFSET)..."
node scripts/bench-pagination.mjs "$@"

# 5. Run Constrained Profile Emulation (4 cores via taskset)
echo -e "\n[5/5] Running constrained-profile emulation (4 CPU cores pinned via taskset)..."
if command -v taskset >/dev/null 2>&1; then
  taskset -c 0-3 node scripts/bench-kernel.mjs --constrained "$@"
else
  echo "[WARN] taskset not found; running with DN_CONSTRAINED=1"
  DN_CONSTRAINED=1 node scripts/bench-kernel.mjs --constrained "$@"
fi

# 6. Generate LaTeX tables & macros
echo -e "\nGenerating LaTeX tables and macros in pfe-report/generated/..."
node scripts/report/gen-bench.mjs

echo -e "\n================================================================================"
echo "  FINAL EVALUATION BENCHMARK SUITE COMPLETE"
echo "  Artifacts saved in: $REPORTS_DIR"
echo "  LaTeX files updated in: pfe-report/generated/"
echo "================================================================================"
