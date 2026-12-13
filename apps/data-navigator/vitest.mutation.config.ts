import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Stryker-only Vitest configuration.
 *
 * Mutation testing re-runs the suite once per surviving mutant, so the scope is
 * deliberately narrowed to the unit tests that cover the high-value pure modules
 * Stryker mutates (see `stryker.config.mjs` -> `mutate`). Running the full
 * `tests/**` suite per mutant would be an order of magnitude slower for no extra
 * signal — these are the only tests that exercise the mutated code.
 *
 * It mirrors the relevant parts of the main `vitest.config.ts` (jsdom env, the
 * `@` -> `src` alias, deterministic mock reset) so behavior matches the real
 * suite; it only swaps `include` for the scoped set and drops coverage/CI
 * reporters that Stryker does not use.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    // Only tests for modules listed in stryker.config.mjs `mutate`. Entries for
    // tests renamed/deleted by the monorepo split were removed (they matched no
    // files and the job crashed before running any mutant).
    include: ["tests/features/desktop/core/menu/menu-composer.test.ts"],
    exclude: ["node_modules", ".next", "out", "dist", "tests/visual"],
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    reporters: ["default"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
