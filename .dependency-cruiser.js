const fs = require("node:fs");
const path = require("node:path");

const APP = "(?:apps/data-navigator/)?";

// Dynamic tsConfig resolution: if running from within a subfolder with its own tsconfig.json,
// use that; otherwise default to apps/data-navigator/tsconfig.json.
const appTsConfig = path.resolve(__dirname, "apps/data-navigator/tsconfig.json");
const cwdTsConfig = path.resolve(process.cwd(), "tsconfig.json");
const tsConfigPath =
  process.cwd() !== __dirname && fs.existsSync(cwdTsConfig) ? cwdTsConfig : appTsConfig;

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "portable-packages-no-browser-dependencies",
      severity: "error",
      comment:
        "Non-UI portable packages must not import UI packages or browser UI libraries (react, react-dom, radix-ui).",
      from: {
        path: "^packages/(?:core|data-engine|storage|plugin-sdk|ai-engine|electron-bridge)/src/",
      },
      to: {
        path: "(?:^packages/ui/|@dn/ui(?:/|$)|(?:^|/)node_modules/(?:[.]pnpm/)?(?:react|react-dom|radix-ui)(?:[@/]|$)|^(?:react|react-dom|radix-ui)(?:/|$))",
      },
    },
    {
      name: "packages-do-not-import-host",
      severity: "error",
      comment:
        "Reusable packages under packages/* must not import from apps/data-navigator/** or any application under apps/*.",
      from: { path: "^packages/" },
      to: {
        path: `(?:^apps/(?:data-navigator/)?|^apps/|^${APP}(?:src|src-tauri|electron)/|@dn/data-navigator(?:/|$)|@dn/app-)`,
      },
    },
    {
      name: "portable-packages-no-privileged-runtime",
      severity: "error",
      comment: "Portable and browser capability packages must not import Node core builtins.",
      from: {
        path: "^packages/[^/]+/src/",
      },
      to: {
        dependencyTypes: ["core"],
      },
    },
    {
      name: "portable-packages-no-native-dependencies",
      severity: "error",
      comment:
        "Portable and browser capability packages must not import native, Electron, or Tauri runtime modules (electron, @tauri-apps/*, @duckdb/node-api, better-sqlite3, node-llama-cpp, sqlite-vec, etc.).",
      from: {
        path: "^packages/[^/]+/",
      },
      to: {
        path: `(?:^${APP}(?:electron|src-tauri)/|(?:^|/)node_modules/(?:[.]pnpm/)?(?:@tauri-apps(?:/|[+])|(?:electron|@duckdb(?:/|[+])node-api|better-sqlite3|better-sqlite3-multiple-ciphers|node-llama-cpp|sqlite-vec|@hocuspocus(?:/|[+])server|bonjour-service)(?:[@/]|$))|^(?:@tauri-apps/|(?:electron|@duckdb/node-api|better-sqlite3|better-sqlite3-multiple-ciphers|node-llama-cpp|sqlite-vec|@hocuspocus/server|bonjour-service)(?:/|$)))`,
      },
    },
    {
      name: "packages-no-private-cross-package-imports",
      severity: "error",
      comment:
        "Packages must consume other workspace packages through declared public exports, never private src/ paths.",
      from: { path: "^packages/([^/]+)/" },
      to: {
        path: "^packages/([^/]+)/src/",
        pathNot: "^packages/$1/",
      },
    },
    {
      name: "analytics-no-ai-assistant",
      severity: "error",
      comment:
        "Analytics owns canonical metric/scope/result definitions and must not depend on @dn/ai-assistant.",
      from: { path: "^packages/analytics/" },
      to: {
        path: "(?:^packages/ai-assistant/|(?:^|/)node_modules/(?:[.]pnpm/)?@dn(?:/|[+])ai-assistant(?:[@/]|$)|^@dn/ai-assistant(?:/|$))",
      },
    },
    {
      name: "ai-assistant-no-telecom",
      severity: "error",
      comment:
        "AI assistant consumes report context through generic contracts and must not depend on @dn/telecom.",
      from: { path: "^packages/ai-assistant/" },
      to: {
        path: "(?:^packages/telecom/|(?:^|/)node_modules/(?:[.]pnpm/)?@dn(?:/|[+])telecom(?:[@/]|$)|^@dn/telecom(?:/|$))",
      },
    },
    {
      name: "analytics-no-telecom",
      severity: "error",
      comment:
        "Analytics keeps generic metric primitives and must not depend on the telecom domain package.",
      from: { path: "^packages/analytics/" },
      to: {
        path: "(?:^packages/telecom/|(?:^|/)node_modules/(?:[.]pnpm/)?@dn(?:/|[+])telecom(?:[@/]|$)|^@dn/telecom(?:/|$))",
      },
    },
    {
      name: "telecom-no-ai-assistant",
      severity: "error",
      comment:
        "Telecom exposes report context through generic host ports and must not depend on @dn/ai-assistant.",
      from: { path: "^packages/telecom/" },
      to: {
        path: "(?:^packages/ai-assistant/|(?:^|/)node_modules/(?:[.]pnpm/)?@dn(?:/|[+])ai-assistant(?:[@/]|$)|^@dn/ai-assistant(?:/|$))",
      },
    },
    {
      name: "visualization-no-desktop",
      severity: "error",
      comment:
        "Visualization receives host dependencies via ports and must not reach into @dn/desktop.",
      from: { path: "^packages/visualization/" },
      to: {
        path: "(?:^packages/desktop/|(?:^|/)node_modules/(?:[.]pnpm/)?@dn(?:/|[+])desktop(?:[@/]|$)|^@dn/desktop(?:/|$))",
      },
    },
    {
      name: "apps-do-not-import-sibling-apps",
      severity: "error",
      comment: "Applications under apps/* cannot import from sibling applications.",
      from: { path: "^apps/([^/]+)/" },
      to: {
        path: "^apps/([^/]+)/",
        pathNot: "^apps/$1/",
      },
    },
    {
      name: "no-circular-in-packages",
      severity: "error",
      comment: "Circular imports in packages/* are forbidden; do not introduce package cycles.",
      from: { path: "^packages/" },
      to: { circular: true },
    },
    {
      name: "no-circular",
      severity: "warn",
      comment: "Circular imports make feature boundaries harder to change.",
      from: { pathNot: "^packages/" },
      to: { circular: true },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment: "Every import must resolve through Node, TypeScript paths, or the local file tree.",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "no-non-package-json",
      severity: "error",
      comment: "Runtime npm imports must be declared in package.json.",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "not-to-test",
      severity: "error",
      comment: "Production code must not import tests.",
      from: { pathNot: "(?:(^|/)tests/|[.](?:test|spec)[.])" },
      to: { path: "(?:(^|/)tests/|[.](?:test|spec)[.])" },
    },
    {
      name: "core-stays-independent",
      severity: "warn",
      comment: "Core modules must not depend on app, composition, adapter, or component layers.",
      from: { path: `^${APP}src/core/` },
      to: { path: `^${APP}src/(app|composition|components)/` },
    },
    {
      name: "no-retired-features-platform",
      severity: "error",
      comment:
        "src/features and src/platform were retired by the package ownership migration; use @dn/* packages, src/adapters, or src/composition.",
      from: {},
      to: { path: `^${APP}src/(features|platform)/` },
    },
    {
      name: "adapters-stay-independent",
      severity: "warn",
      comment: "Host adapters must not depend on app, composition, or component layers.",
      from: { path: `^${APP}src/adapters/` },
      to: { path: `^${APP}src/(app|composition|components)/` },
    },
    {
      name: "shared-stays-light",
      severity: "warn",
      comment: "Shared utilities stay dependency-light and must not reach into product layers.",
      from: { path: `^${APP}src/shared/` },
      to: {
        path: `^${APP}src/(app|core|composition|adapters|components|design|workers)/`,
      },
    },
    {
      name: "not-to-dev-dep-from-src",
      severity: "error",
      comment: "Browser production code must not import packages declared only as devDependencies.",
      from: {
        path: `^${APP}src/`,
        pathNot: [
          "[.](?:stories|test|spec)[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          // Dev-only profiler: react-scan is gated behind `NODE_ENV !== "production"`
          // and loaded via dynamic `import()` so it is dead-code-eliminated from prod
          // bundles (see react-scan-dev.ts). It correctly stays a devDependency and
          // never ships, so this single file is exempt from the prod-import rule.
          `^${APP}src/adapters/perf/react-scan-dev[.]ts$`,
          // Same pattern for the React Query devtools island: NODE_ENV-gated
          // dynamic import, dead-code-eliminated from production bundles.
          `^${APP}src/components/query-devtools[.]tsx$`,
        ],
      },
      to: {
        dependencyTypes: ["npm-dev"],
        dependencyTypesNot: ["type-only"],
        pathNot: ["^node_modules/@types/"],
      },
    },
    {
      name: "no-cloud-ai-or-telemetry",
      severity: "error",
      comment:
        "Offline-first: forbid cloud LLM SDKs and telemetry anywhere. Replaces scripts/check-provider-boundaries.mjs — all AI must run locally via @dn/ai-engine.",
      from: {},
      to: {
        path: "node_modules/(?:[.]pnpm/)?(?:@ai-sdk[@+/]|@anthropic-ai[@+/]sdk|@anthropic[@+/]|@vercel[+/]ai|@sentry[@+/]|ai[@/]|ai-sdk[@/]|sentry[@/])",
        // `import type` references (e.g. UIMessage/ToolUIPart in ai-elements)
        // are erased at compile time and ship zero SDK code — same carve-out
        // as not-to-dev-dep-from-src. Only runtime imports can phone home.
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "ai-engine-only-in-adapters-or-workers",
      severity: "error",
      comment:
        "Local-LLM engine packages may only be imported under src/adapters/ai, src/workers, or a genuine Web Worker entry point (a *.worker.ts / *-worker.ts module run off-thread). Everything else (UI/feature code) must consume @dn/ai-engine so capability routing + the WebGPU-safety demotion apply uniformly. Worker entry points are excluded because they already run in an isolated thread and load the engine directly via new Worker(new URL(...)).",
      from: {
        path: `^${APP}src/`,
        // Allowed homes for the heavy engine import:
        //  - src/adapters/ai/** (the central provider/adapter layer)
        //  - src/workers/** (shared worker pool)
        //  - any genuine Web Worker entry point, identified by a
        //    `*.worker.ts` / `*-worker.ts` filename, regardless of folder.
        //    This intentionally does NOT broaden to all of src/composition.
        pathNot: [`^${APP}src/(?:adapters/ai|workers)/`, "[.-]worker[.]ts$"],
      },
      to: { path: "(?:@mlc-ai/web-llm|@huggingface/transformers|@xenova/transformers)" },
    },
    {
      name: "renderer-no-main-only-natives",
      severity: "error",
      comment:
        "Renderer code under src/ must not import main-process-only native packages (these have no browser build and would crash the renderer / leak the privileged boundary). They belong in electron/, scripts, or a main-only adapter that the renderer reaches via IPC. EXCEPTIONS: electron/, scripts/, *.config.*, and src/platform/auth/auth-database.ts (a Node-only better-auth adapter loaded lazily in the main/server context, never bundled into the browser).",
      from: {
        path: `^${APP}src/`,
        pathNot: [
          "[.]config[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          "[.](?:stories|test|spec)[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          // Known main-only / server-only adapters consumed by the renderer via IPC
          // or only ever executed in the Node/server context, never bundled to the
          // browser. Keep this list tight so genuine renderer leaks are still caught.
          `^${APP}src/adapters/auth/auth-database[.]ts$`,
          // db-bootstrap's native access (better-sqlite3 require, node:sqlite
          // builtin) is function-scoped and guarded; its only importers are the
          // main-only auth-database adapter, electron/*, and tests — it is never
          // re-exported through src/adapters/storage/index, so no renderer bundle
          // includes it.
          `^${APP}src/adapters/storage/db-bootstrap[.]ts$`,
        ],
      },
      to: {
        path: "(?:(?:^|/)node_modules/(?:[.]pnpm/)?(?:@duckdb(?:/|[+])node-api|better-sqlite3|better-sqlite3-multiple-ciphers|node-llama-cpp|sqlite-vec|@hocuspocus(?:/|[+])server|bonjour-service)(?:[@/]|$)|^(?:@duckdb/node-api|better-sqlite3|better-sqlite3-multiple-ciphers|node-llama-cpp|sqlite-vec|@hocuspocus/server|bonjour-service)(?:/|$))",
      },
    },
    {
      name: "renderer-no-node-builtins",
      severity: "error",
      comment:
        "Renderer code under src/ must not import Node core builtins (node:* / fs, path, crypto, child_process, …). These only exist in the privileged main process; importing them in renderer code either crashes in the browser or signals a main↔renderer boundary leak. Use the preload-exposed IPC bridge instead. EXCEPTIONS: electron/, scripts/, *.config.*, and src/platform/auth/auth-database.ts (Node-only better-auth adapter loaded lazily in the main/server context).",
      from: {
        path: `^${APP}src/`,
        pathNot: [
          "[.]config[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          "[.](?:stories|test|spec)[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          `^${APP}src/adapters/auth/auth-database[.]ts$`,
          // Same main-only standing: db-bootstrap's node:sqlite access is
          // function-scoped behind process.getBuiltinModule?.() and never
          // executes in the browser. See renderer-no-main-only-natives.
          `^${APP}src/adapters/storage/db-bootstrap[.]ts$`,
          // Next.js server-side utilities (Node.js runtime only, never bundled to browser)
          `^${APP}src/server/`,
          // Next.js server proxy / middleware (Node.js runtime only, never bundled to browser)
          `^${APP}src/proxy[.]ts$`,
        ],
      },
      to: {
        dependencyTypes: ["core"],
      },
    },
    {
      name: "renderer-no-electron",
      severity: "error",
      comment:
        "Renderer code under src/ must not import the `electron` module. It only exists in the privileged main process; reaching for it from renderer code crashes in the browser and is a main↔renderer boundary leak. Use the preload-exposed IPC bridge instead. EXCEPTIONS: electron/, scripts/, *.config.*, and src/platform/auth/auth-database.ts.",
      from: {
        path: `^${APP}src/`,
        pathNot: [
          "[.]config[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          "[.](?:stories|test|spec)[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          `^${APP}src/adapters/auth/auth-database[.]ts$`,
        ],
      },
      to: {
        path: "(?:(?:^|/)node_modules/(?:[.]pnpm/)?electron(?:[@/]|$)|^electron(?:/|$))",
      },
    },
    {
      name: "renderer-tauri-only-in-adapters",
      severity: "error",
      comment:
        "Renderer code under src/ must keep @tauri-apps/* runtime bindings inside src/adapters/ rather than importing Tauri APIs directly in features or UI components.",
      from: {
        path: `^${APP}src/`,
        pathNot: [
          "[.]config[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          "[.](?:stories|test|spec)[.](?:ts|tsx|js|jsx|mjs|cjs)$",
          `^${APP}src/adapters/`,
        ],
      },
      to: {
        path: "(?:(?:^|/)node_modules/(?:[.]pnpm/)?@tauri-apps(?:/|[+])|^@tauri-apps/)",
      },
    },
    {
      name: "ui-primitives-stay-pure",
      severity: "warn",
      comment:
        "shadcn UI primitives (src/components/ui, src/design) must not import product layers, so they stay swappable and visually cohesive.",
      from: { path: `^${APP}src/(components/ui|design)/` },
      to: { path: `^${APP}src/(app|composition|adapters|core)/` },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment:
        "Modules nothing imports are likely dead or half-wired (the 'half-implemented stacks' problem). Wire them up or delete them.",
      from: {
        orphan: true,
        pathNot: [
          "[.]d[.]ts$",
          "[.]stories[.](?:ts|tsx|mdx)$",
          "[.](?:test|spec)[.](?:ts|tsx)$",
          `^${APP}src/app/.+/(?:page|layout|loading|error|template|not-found|route|default|global-error)[.]tsx?$`,
          `^${APP}src/app/(?:layout|page|error|loading|not-found|global-error|sitemap|robots)[.]tsx?$`,
          `^${APP}src/types/`,
          `^${APP}src/workers/.+[.]worker[.]ts$`,
          "next-env[.]d[.]ts$",
          "[.]config[.](?:ts|js|mjs|cjs)$",
          "^packages/[^/]+/src/index[.]ts$",
          "^packages/[^/]+/src/plugin[.]ts$",
          "(?:^|/)dist/",
        ],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: ["node_modules"] },
    exclude: {
      path: [`^${APP}src/app/favicon[.]ico$`, `^${APP}src/app/globals[.]css$`, "(?:^|/)dist/"],
    },
    tsConfig: {
      fileName: tsConfigPath,
    },
    tsPreCompilationDeps: "specify",
    enhancedResolveOptions: {
      conditionNames: ["import", "require", "node", "browser", "default", "types"],
      extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css"],
      exportsFields: ["exports"],
      mainFields: ["browser", "module", "main", "types", "typings"],
    },
    reporterOptions: {
      dot: {
        collapsePattern: "node_modules/(?:@[^/]+/[^/]+|[^/]+)",
      },
      text: {
        highlightFocused: true,
      },
    },
  },
};
