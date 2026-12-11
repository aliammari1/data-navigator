// @ts-check
/**
 * Stryker mutation-testing config.
 *
 * Mutation testing measures *test quality*: Stryker injects small faults
 * ("mutants") into the source, re-runs the suite, and reports how many mutants
 * the tests detect ("kill"). A high score validates that the unit tests for a
 * module actually catch regressions; surviving mutants pinpoint untested logic.
 *
 * Scope is intentionally narrow — a handful of pure, high-value modules — so a
 * full run stays minutes, not hours. Each mutated module is paired with the unit
 * suite that exercises it via `vitest.mutation.config.ts` (the runner's config).
 *
 * Modules under test:
 *   - src/shared/duckdb-summary.ts                               (SUMMARIZE coercion)
 *   - ../../packages/data-import/src/pipeline/summarize.ts        (column-info mapping)
 *   - ../../packages/telecom/src/domain/sql.ts                            (SQL-escaping + canal/status SQL builders)
 *   - ../../packages/ai-engine/src/structured.ts                     (JSON repair/parse for AI output)
 *   - packages/desktop-bridge/src/filter-guard.ts                                   (IPC filter sanitization)
 *   - src-tauri/src/collab.rs                                 (CSPRNG pairing-code generation)
 *   - src/composition/desktop/core/menu/menu-composer.ts            (menu composition rules)
 *
 * Run: `pnpm run test:mutation`  (alias for `stryker run`).
 */

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  $schema: "./node_modules/@stryker-mutator/core/schema/stryker-schema.json",
  packageManager: "pnpm",
  // Explicit plugin load: pnpm's nested/symlinked node_modules layout defeats
  // Stryker's default "@stryker-mutator/*" auto-discovery glob, so name the
  // vitest runner directly (otherwise: 'Cannot find TestRunner plugin "vitest"').
  plugins: ["@stryker-mutator/vitest-runner"],
  testRunner: "vitest",
  vitest: {
    // Run only the scoped unit tests, not the whole tests/** suite, per mutant.
    configFile: "vitest.mutation.config.ts",
  },
  reporters: ["html", "clear-text", "progress", "json"],
  htmlReporter: { fileName: "reports/mutation/mutation.html" },
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  // Tight scope keeps the run sane. Only mutate the high-value pure modules;
  // restrict to their exported logic so the score reflects the public contract.
  mutate: [
    "src/shared/duckdb-summary.ts",
    "../../packages/data-import/src/pipeline/summarize.ts",
    "../../packages/telecom/src/domain/sql.ts",
    "../../packages/ai-engine/src/structured.ts",
    "packages/desktop-bridge/src/filter-guard.ts",
    "src-tauri/src/collab.rs",
    "src/composition/desktop/core/menu/menu-composer.ts",
  ],
  // Be conservative on a medium-end PC: leave cores free for the OS / dev work.
  concurrency: 4,
  // Cache mutant results across runs so re-runs after small diffs are fast
  // (2026 best practice for scaling mutation testing without runaway CI time).
  // Kept outside `tempDirName` (which `cleanTempDir` wipes every run) and
  // inside the already-gitignored `reports/mutation/` dir alongside the other
  // reporters.
  incremental: true,
  incrementalFile: "reports/mutation/stryker-incremental.json",
  // Skip mutants in a test as soon as one survives long enough — keeps runtime
  // bounded without changing the score (timeout for hung mutants only).
  timeoutMS: 60000,
  timeoutFactor: 2,
  // Fail the quality gate if the score falls below the verified post-split baseline.
  thresholds: { high: 80, low: 70, break: 68 },
  // Disable type-checking of mutants (we mutate already-typecheck-clean source;
  // ts checks per-mutant would dominate runtime for no extra signal).
  checkers: [],
  tempDirName: ".stryker-tmp",
  cleanTempDir: true,
};
