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
 *   - src/composition/desktop/core/menu/menu-composer.ts            (menu composition rules)
 *
 * Scope is limited to files under this app root: Stryker (JS) cannot instrument
 * files outside its root directory (the previous `../../packages/**` entries,
 * moved here by the monorepo split, matched no files) and cannot parse Rust
 * sources (the previous `src-tauri/src/collab.rs` entry crashed the run; Rust
 * is covered by `cargo nextest` in tauri-desktop.yml's rust-check job).
 * Package logic (@dn/data-import, @dn/telecom, @dn/ai-engine, @dn/desktop-bridge)
 * is covered by those packages' own test suites.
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
  // `inPlace` skips Stryker's TSConfigPreprocessor, which calls
  // `ts.parseConfigFileTextToJson` — removed in the workspace TypeScript 7.x
  // catalog (upstream Stryker bug, present in v9.6.1 and v10.x). Stryker keeps
  // copies of originals in tempDirName and restores them after the run.
  inPlace: true,
  reporters: ["html", "clear-text", "progress", "json"],
  htmlReporter: { fileName: "reports/mutation/mutation.html" },
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  // Tight scope keeps the run sane. Only mutate the high-value pure modules;
  // restrict to their exported logic so the score reflects the public contract.
  mutate: ["src/composition/desktop/core/menu/menu-composer.ts"],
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
