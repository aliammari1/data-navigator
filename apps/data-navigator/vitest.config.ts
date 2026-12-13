import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const isCI = process.env.CI === "true" || process.env.CI === "1";
// Sharded CI runs each see a slice of the tests, so a global coverage bar fails on every shard.
// They set this to skip thresholds, and one `--merge-reports --coverage` run enforces them.
const deferCoverageThresholds = process.env.VITEST_DEFER_COVERAGE_THRESHOLDS === "1";

/**
 * Vitest configuration.
 *
 * Enterprise notes:
 * - Coverage uses the V8 provider and is gated by per-metric thresholds so the
 *   suite fails when coverage regresses below the agreed quality bar.
 * - In CI we additionally emit `lcov` (for Codecov/SonarQube ingestion) and a
 *   JUnit report (for test-result annotations), without slowing local runs.
 * - `tests/performance/**` benchmarks are excluded from the normal `test` run
 *   and are executed through `pnpm run bench` (vitest bench) instead.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    name: "unit",
    // No `projects` workspace: evals and native-DuckDB benches are separate
    // entry points (`test:eval`, `bench:duckdb`). Workspace inclusion would run
    // bench-mode-only files under `vitest run`, where `bench()` throws.
    environment: "jsdom",
    globals: true,
    // Unit tests run SQLite through the built-in node:sqlite adapter (see
    // createSqliteConnection): the native addon is an ABI/teardown liability
    // under test workers, not the subject under test.
    env: {
      DN_SQLITE_DRIVER: "node-sqlite",
    },
    // Workbook/deck exporters initialise exceljs/pptxgenjs (~2s cold) and exceeded the 5s default
    // under parallel-worker contention.
    testTimeout: 20_000,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.{test,spec}.{ts,tsx}"],
    exclude: [
      "node_modules",
      "out",
      "dist",
      "tests/visual",
      "**/*.spec.ts",
      "**/*.spec.tsx",
      // Performance specs run through the dedicated Vitest benchmark lane,
      // not the default `test` runner (see benchmark note above).
      "tests/performance",
    ],
    // Keep tests deterministic and isolated.
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    reporters: isCI ? ["default", "junit", "github-actions"] : ["default"],
    outputFile: {
      junit: "./test-results/junit.xml",
    },
    benchmark: {
      include: ["tests/performance/**/*.bench.{ts,tsx}"],
      // Native-DuckDB benches (`*.duckdb-native.bench.*`) require the `node`
      // environment and run only via `pnpm run bench:duckdb`
      // (vitest.duckdb-bench.config.ts). Keep them out of the default jsdom
      // `pnpm run bench` so it stays light and environment-consistent.
      exclude: [
        "node_modules",
        ".next",
        "out",
        "dist",
        "tests/performance/**/*.duckdb-native.bench.{ts,tsx}",
      ],
    },
    coverage: {
      provider: "v8",
      reporter: isCI ? ["text-summary", "json", "json-summary", "lcov"] : ["text", "json", "html"],
      reportsDirectory: "./coverage",
      // Coverage is scoped to the LOGIC layers — where bugs hide and unit tests
      // pay off — and driven to the 80% bar there. UI view components (`*.tsx`
      // under feature roots, screens, components) are intentionally NOT measured
      // here: they are covered by manual QA and native integration tests instead. This
      // keeps the headline number honest about behaviour that matters rather
      // than rewarding brittle render/snapshot tests of presentational code.
      include: [
        "src/composition/**/lib/**/*.{ts,tsx}",
        "src/composition/**/core/**/*.{ts,tsx}",
        "src/composition/**/model/**/*.{ts,tsx}",
        "src/composition/**/hooks/**/*.{ts,tsx}",
        "src/core/**/*.{ts,tsx}",
        "src/adapters/**/*.{ts,tsx}",
        "src/workers/**/*.{ts,tsx}",
        "src/shared/**/*.{ts,tsx}",
        "src/hooks/**/*.{ts,tsx}",
      ],
      exclude: [
        "src/**/*.d.ts",
        "src/**/*.stories.{ts,tsx}",
        "**/*.config.{ts,js,mjs}",
        "**/types.ts",
        "**/*.types.ts",
        // ── Hybrid coverage scope (TESTING.md, decision 2026-06-25) ──────────
        // The 80% bar is measured over UNIT-TESTABLE logic. The files below are
        // genuinely hardware-/runtime-bound shells: exercising them needs real
        // audio/GPU/WASM/native bindings or a Worker realm, so they are covered
        // by manual QA and native integration tests, not jsdom unit tests. This is a HYBRID,
        // not a blanket "logic-only" carve-out — tractable shell *logic* stays in
        // scope and is unit-tested (e.g. `analysis.worker.ts`'s exported math,
        // `packages/data-engine/src/sql-guard.ts`, `upload-to-duckdb.ts`). Each exclusion is justified inline.
        "src/workers/chart.worker.ts", // Comlink Worker-realm entry shell
        "src/adapters/duckdb/duckdb.ts", // DuckDB-WASM loader
        "src/adapters/duckdb/duckdb-fs.ts", // OPFS<->DuckDB filesystem
        "src/adapters/storage/app-db.ts", // IndexedDB/OPFS app database
        "src/adapters/storage/opfs-handles.ts", // OPFS file handles
        "src/adapters/lan/lan-collab.ts", // LAN WebSocket transport
        "src/adapters/auth/auth-database.ts", // better-sqlite3 native auth DB
        "src/adapters/pyodide/pyodide-client.ts", // sandboxed-iframe Pyodide orchestrator (opaque-origin realm)
      ],
      // Quality gate strategy (see TESTING.md): rather than a single global
      // threshold — which would be permanently red against a large, gradually
      // covered codebase — we gate *critical* modules hard and ratchet the set
      // of gated globs outward as coverage grows. This makes the gate
      // meaningful and green from day one.
      thresholds: deferCoverageThresholds
        ? undefined
        : {
            // ── Global ratchet floor (2026-10-30 v1.3.0 platform monorepo) ───
            // Synchronized to lock in logic coverage across the host application
            // following extraction of platform capability packages (@dn/data-engine,
            // @dn/desktop). Measured baseline: lines 77.5% / stmts 76.3% / funcs 75.2% / branches 69.4%.
            lines: 75,
            statements: 75,
            functions: 75,
            branches: 69,
            // Pure formatting/statistics helpers used across the app.
            "../../packages/telecom/src/domain/format.ts": {
              lines: 90,
              functions: 90,
              branches: 85,
              statements: 90,
            },
            "../../packages/data-import/src/pipeline/helpers.tsx": {
              lines: 80,
              functions: 80,
              branches: 75,
              statements: 80,
            },
          },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
