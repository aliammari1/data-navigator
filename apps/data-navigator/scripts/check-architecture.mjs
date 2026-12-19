import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(scriptDir, "../../..");
const sourceExt = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]);
const resolutionExt = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".css",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".wasm",
  ".woff",
  ".woff2",
];

// Non-UI portable packages must stay free of browser UI libraries.
const portableNoUiPackages = new Set([
  "ai-engine",
  "core",
  "data-engine",
  "desktop-bridge",
  "plugin-sdk",
  "storage",
]);
const browserUiRoots = new Set(["react", "react-dom", "radix-ui"]);

const forbiddenNativeModules = new Set([
  "electron",
  "@duckdb/node-api",
  "better-sqlite3",
  "better-sqlite3-multiple-ciphers",
  "node-llama-cpp",
  "sqlite-vec",
  "@hocuspocus/server",
  "bonjour-service",
]);
const mainOnlyNativeModules = new Set([
  "@duckdb/node-api",
  "better-sqlite3",
  "better-sqlite3-multiple-ciphers",
  "node-llama-cpp",
  "sqlite-vec",
  "@hocuspocus/server",
  "bonjour-service",
]);
const aiEnginePackages = new Set([
  "@mlc-ai/web-llm",
  "@huggingface/transformers",
  "@xenova/transformers",
]);

const nodeBuiltins = new Set(builtinModules);
const importPattern =
  /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

function isNodeBuiltin(specifier) {
  if (specifier.startsWith("node:")) return true;
  return nodeBuiltins.has(specifier);
}

function isInside(file, directory) {
  const relative = path.relative(directory, file);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function toPosix(filePath) {
  return filePath.replaceAll(path.sep, "/");
}

function packageRoot(specifier) {
  if (specifier.startsWith("@")) {
    const [scope, name] = specifier.split("/");
    return name ? `${scope}/${name}` : specifier;
  }
  return specifier.split("/")[0];
}

function matchesModuleRoot(specifier, root) {
  return specifier === root || specifier.startsWith(`${root}/`);
}

function isForbiddenNative(specifier) {
  if (specifier === "@tauri-apps" || specifier.startsWith("@tauri-apps/")) return true;
  return [...forbiddenNativeModules].some((root) => matchesModuleRoot(specifier, root));
}

function isMainOnlyNative(specifier) {
  return [...mainOnlyNativeModules].some((root) => matchesModuleRoot(specifier, root));
}

function isTauriPackage(specifier) {
  return specifier === "@tauri-apps" || specifier.startsWith("@tauri-apps/");
}

function isAiEnginePackage(specifier) {
  return [...aiEnginePackages].some((root) => matchesModuleRoot(specifier, root));
}

function isCloudAiOrTelemetry(specifier) {
  if (specifier.startsWith("@ai-sdk/") || specifier.startsWith("@anthropic/")) return true;
  if (specifier.startsWith("@sentry/")) return true;
  if (
    matchesModuleRoot(specifier, "@anthropic-ai/sdk") ||
    matchesModuleRoot(specifier, "@vercel/ai") ||
    matchesModuleRoot(specifier, "ai") ||
    matchesModuleRoot(specifier, "ai-sdk") ||
    matchesModuleRoot(specifier, "sentry")
  ) {
    return true;
  }
  return false;
}

function isBarePackageImport(specifier) {
  if (!specifier || specifier.startsWith(".") || specifier.startsWith("/")) return false;
  if (specifier.startsWith("@/") || specifier.startsWith("#")) return false;
  if (isNodeBuiltin(specifier)) return false;
  return true;
}

function statementIsTypeOnly(statement) {
  const trimmed = statement.trim();
  if (/^(?:import|export)\s+type\b/.test(trimmed)) return true;
  const named = trimmed.match(/^(?:import|export)\s*\{([^}]*)\}/s);
  if (!named) return false;
  const specifiers = named[1]
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return specifiers.length > 0 && specifiers.every((part) => /^type\s+/.test(part));
}

function isTestPath(filePath) {
  return /(?:^|\/)tests(?:\/|$)|\.(?:test|spec)\./.test(filePath);
}

function ignoredRanges(text) {
  const ranges = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    const next = text[index + 1];
    if (char === "/" && next === "/") {
      const start = index;
      index += 2;
      while (index < text.length && text[index] !== "\n") index += 1;
      ranges.push([start, index]);
      continue;
    }
    if (char === "/" && next === "*") {
      const start = index;
      index += 2;
      while (index < text.length && !(text[index] === "*" && text[index + 1] === "/")) {
        index += 1;
      }
      index = Math.min(text.length, index + 2);
      ranges.push([start, index]);
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      const start = index;
      const quote = char;
      index += 1;
      while (index < text.length) {
        if (text[index] === "\\") {
          index += 2;
          continue;
        }
        if (text[index] === quote) {
          index += 1;
          break;
        }
        if (quote !== "`" && text[index] === "\n") {
          break;
        }
        index += 1;
      }
      ranges.push([start, index]);
      continue;
    }
    index += 1;
  }
  return ranges;
}

function isIgnoredIndex(index, ranges) {
  for (const [start, end] of ranges) {
    if (index < start) return false;
    if (index >= start && index < end) return true;
  }
  return false;
}

function resolveExisting(basePath) {
  const candidates = [basePath];
  const extension = path.extname(basePath);
  if ([".js", ".jsx", ".mjs", ".cjs"].includes(extension)) {
    const stem = basePath.slice(0, -extension.length);
    for (const sourceExt of [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]) {
      candidates.push(`${stem}${sourceExt}`);
    }
  }
  for (const candidateExt of resolutionExt) candidates.push(`${basePath}${candidateExt}`);
  for (const candidateExt of resolutionExt) {
    candidates.push(path.join(basePath, `index${candidateExt}`));
  }
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * Runs the source-level architecture guard against a repository root.
 *
 * Turborepo `turbo boundaries` owns package dependency rules and declared
 * dependency checks; this guard enforces file-level, runtime/privilege, and
 * ownership constraints that package tags cannot express.
 *
 * @param {string} [repoRoot]
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkArchitecture(repoRoot = defaultRepoRoot) {
  const appRoot = path.join(repoRoot, "apps", "data-navigator");
  const src = path.join(appRoot, "src");
  const packagesDir = path.join(repoRoot, "packages");
  const appsDir = path.join(repoRoot, "apps");

  const errors = [];
  const warnings = [];
  const graph = new Map();
  const resolutionCache = new Map();

  const repoRelative = (file) => toPosix(path.relative(repoRoot, file));
  const appRelative = (file) => toPosix(path.relative(appRoot, file));

  const appManifestPath = path.join(appRoot, "package.json");
  const appManifest = existsSync(appManifestPath)
    ? JSON.parse(readFileSync(appManifestPath, "utf8"))
    : {};
  const appDependencies = new Set(Object.keys(appManifest.dependencies ?? {}));
  const appDevDependencies = new Set(Object.keys(appManifest.devDependencies ?? {}));

  function walk(dir) {
    if (!existsSync(dir)) return [];
    const entries = readdirSync(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (
          entry.name === "node_modules" ||
          entry.name === ".next" ||
          entry.name === "dist" ||
          entry.name === ".turbo" ||
          entry.name === "out"
        ) {
          continue;
        }
        files.push(...walk(full));
        continue;
      }
      if (entry.isFile() && sourceExt.has(path.extname(entry.name))) {
        files.push(full);
      }
    }
    return files;
  }

  function area(relative) {
    if (relative.startsWith("src/app/")) return "app";
    if (relative.startsWith("src/composition/")) return "composition";
    if (relative.startsWith("src/adapters/")) return "adapters";
    if (relative.startsWith("src/core/")) return "core";
    if (relative.startsWith("src/shared/")) return "shared";
    if (relative.startsWith("src/components/")) return "components";
    if (relative.startsWith("src/design/")) return "design";
    if (relative.startsWith("src/workers/")) return "workers";
    return "other";
  }

  function localBasePath(file, specifier) {
    const clean = specifier.split("?")[0].split("#")[0];
    if (clean.startsWith(".")) return path.resolve(path.dirname(file), clean);
    if (clean.startsWith("@/")) {
      if (!isInside(file, appRoot)) return null;
      return path.join(src, clean.slice(2));
    }
    return null;
  }

  function resolveLocal(file, specifier) {
    const base = localBasePath(file, specifier);
    if (!base) return null;
    if (!resolutionCache.has(base)) {
      resolutionCache.set(base, resolveExisting(base));
    }
    return resolutionCache.get(base);
  }

  function relativeTarget(file, specifier, resolvedLocal) {
    if (resolvedLocal) return repoRelative(resolvedLocal);
    const clean = specifier.split("?")[0].split("#")[0];
    if (clean.startsWith(".")) {
      return repoRelative(path.resolve(path.dirname(file), clean));
    }
    if (clean.startsWith("@/") && isInside(file, appRoot)) {
      return toPosix(path.join("apps/data-navigator/src", clean.slice(2)));
    }
    return null;
  }

  function appTargetRelative(file, specifier) {
    const clean = specifier.split("?")[0].split("#")[0];
    if (clean.startsWith("@/")) return `src/${clean.slice(2)}`;
    if (!clean.startsWith(".")) return null;
    const relative = appRelative(path.resolve(path.dirname(file), clean));
    return relative.startsWith("..") ? null : relative;
  }

  function recordEdge(file, resolvedLocal) {
    if (!resolvedLocal) return;
    if (resolvedLocal.split(path.sep).includes("node_modules")) return;
    if (!graph.has(file)) graph.set(file, new Set());
    graph.get(file).add(resolvedLocal);
  }

  function analyzeFiles(files, checker) {
    for (const file of files) {
      if (!statSync(file).isFile()) continue;
      const text = readFileSync(file, "utf8");
      const stringsAndComments = ignoredRanges(text);
      const lineStarts = [0];
      for (let i = 0; i < text.length; i += 1) {
        if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
      }

      importPattern.lastIndex = 0;
      let match;
      while ((match = importPattern.exec(text)) !== null) {
        if (isIgnoredIndex(match.index, stringsAndComments)) continue;
        const specifier = match[1] ?? match[2] ?? match[3];
        if (!specifier) continue;
        const statement = match[0];
        const typeOnly = statementIsTypeOnly(statement);
        const resolvedLocal = resolveLocal(file, specifier);
        recordEdge(file, resolvedLocal);

        let low = 0;
        let high = lineStarts.length - 1;
        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          if (lineStarts[mid] <= match.index) low = mid + 1;
          else high = mid - 1;
        }
        const line = high + 1;
        const location = `${repoRelative(file)}:${line}`;

        if (localBasePath(file, specifier) && !resolvedLocal) {
          errors.push(`${location} imports unresolved module ${specifier}`);
        }

        if (!typeOnly && isCloudAiOrTelemetry(specifier)) {
          errors.push(
            `${location} imports cloud AI or telemetry package ${specifier}; all AI must run locally via @dn/ai-engine`,
          );
        }

        const sourceRel = repoRelative(file);
        if (!isTestPath(sourceRel)) {
          const targetRel = relativeTarget(file, specifier, resolvedLocal);
          if ((targetRel && isTestPath(targetRel)) || isTestPath(specifier)) {
            errors.push(`${location} production code must not import test module ${specifier}`);
          }
        }

        checker(file, specifier, line, { statement, typeOnly, resolvedLocal });
      }
    }
  }

  function isDevDepExempt(fileRel) {
    return (
      /\.config\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(fileRel) ||
      /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(fileRel) ||
      fileRel === "src/adapters/perf/react-scan-dev.ts" ||
      fileRel === "src/components/query-devtools.tsx"
    );
  }

  function checkImport(file, specifier, line, context) {
    const fileRel = appRelative(file);
    const location = `${fileRel}:${line}`;
    const fileArea = area(fileRel);
    const target = appTargetRelative(file, specifier);

    if (
      specifier.startsWith("@/features/") ||
      specifier.startsWith("@/platform/") ||
      target?.startsWith("src/features/") ||
      target?.startsWith("src/platform/")
    ) {
      errors.push(
        `${location} imports retired path ${specifier}; use @dn/* packages, @/adapters, or @/composition`,
      );
    }

    if (specifier.startsWith("@/lib/")) {
      errors.push(`${location} imports retired legacy module ${specifier}`);
    }

    if (
      specifier.startsWith("@/components/dashboard/") ||
      specifier.startsWith("@/components/agent-canvas/")
    ) {
      errors.push(`${location} imports moved feature UI ${specifier}`);
    }

    if (fileArea === "core" && target && /^src\/(?:app|composition|components)\//.test(target)) {
      warnings.push(`${location} core should stay independent of ${specifier}`);
    }

    if (
      fileArea === "adapters" &&
      target &&
      /^src\/(?:app|composition|components)\//.test(target)
    ) {
      warnings.push(`${location} adapters should stay independent of ${specifier}`);
    }

    if (fileArea === "shared") {
      if (specifier.startsWith("@/") && specifier !== "@/shared/utils") {
        errors.push(`${location} shared must stay dependency-light: ${specifier}`);
      } else if (
        target &&
        /^src\/(?:app|core|composition|adapters|components|design|workers)(?:\/|$)/.test(target)
      ) {
        errors.push(`${location} shared must stay dependency-light: ${specifier}`);
      }
    }

    if (
      (fileRel.startsWith("src/components/ui/") || fileRel.startsWith("src/design/")) &&
      target &&
      /^src\/(?:app|composition|adapters|core)(?:\/|$)/.test(target)
    ) {
      warnings.push(`${location} UI primitives must stay pure of product layers: ${specifier}`);
    }

    if (
      !context.typeOnly &&
      !isDevDepExempt(fileRel) &&
      isBarePackageImport(specifier) &&
      !specifier.startsWith("@types/")
    ) {
      const root = packageRoot(specifier);
      if (appDevDependencies.has(root) && !appDependencies.has(root)) {
        errors.push(
          `${location} browser production code must not import devDependency ${specifier}`,
        );
      }
    }

    if (
      isAiEnginePackage(specifier) &&
      !fileRel.startsWith("src/adapters/ai/") &&
      !fileRel.startsWith("src/workers/") &&
      !/[.-]worker\.ts$/.test(fileRel)
    ) {
      errors.push(
        `${location} local AI engine ${specifier} is only allowed in adapters/ai, workers, or worker entry points`,
      );
    }

    const configOrTestFile =
      /\.config\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(fileRel) ||
      /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(fileRel);
    const isAuthDatabase = fileRel === "src/adapters/auth/auth-database.ts";
    const isDbBootstrap = fileRel === "src/adapters/storage/db-bootstrap.ts";

    if (!configOrTestFile && !isAuthDatabase && !isDbBootstrap && isMainOnlyNative(specifier)) {
      errors.push(
        `${location} renderer code must not import main-process-only native package ${specifier}`,
      );
    }

    if (
      !configOrTestFile &&
      !isAuthDatabase &&
      !isDbBootstrap &&
      !fileRel.startsWith("src/server/") &&
      fileRel !== "src/proxy.ts" &&
      isNodeBuiltin(specifier)
    ) {
      errors.push(
        `${location} renderer code must not import Node core builtin ${specifier}; use the IPC bridge`,
      );
    }

    if (!configOrTestFile && !isAuthDatabase && matchesModuleRoot(specifier, "electron")) {
      errors.push(`${location} renderer code must not import electron`);
    }

    if (!configOrTestFile && !fileRel.startsWith("src/adapters/") && isTauriPackage(specifier)) {
      errors.push(
        `${location} renderer code must keep @tauri-apps imports inside src/adapters/: ${specifier}`,
      );
    }
  }

  function checkPackageImport(file, specifier, line, context) {
    const relative = repoRelative(file);
    const location = `${relative}:${line}`;
    const parts = relative.split("/");
    const pkgName = parts[0] === "packages" ? parts[1] : "";
    const inPackageSrc = relative.startsWith(`packages/${pkgName}/src/`);
    const targetRel = relativeTarget(file, specifier, context.resolvedLocal);

    if (
      specifier.startsWith("@/") ||
      specifier === "@dn/data-navigator" ||
      specifier.startsWith("@dn/data-navigator/") ||
      specifier.includes("apps/data-navigator")
    ) {
      errors.push(`${location} package must not import host module ${specifier}`);
    }

    if (targetRel?.startsWith("apps/")) {
      errors.push(`${location} package must not import host path ${specifier}`);
    }

    if (specifier.startsWith("@dn/app-")) {
      errors.push(`${location} package must not import application module ${specifier}`);
    }

    if (specifier.startsWith("@/lib/") || specifier.includes("/lib/legacy")) {
      errors.push(`${location} package imports retired legacy module ${specifier}`);
    }

    const importedPackageSrc = specifier.match(/^@dn\/([^/]+)\/src(?:\/|$)/)?.[1];
    const targetPackageSrc = targetRel?.match(/^packages\/([^/]+)\/src\//)?.[1];
    const privatePackage = importedPackageSrc ?? targetPackageSrc;
    if (privatePackage && privatePackage !== pkgName) {
      errors.push(
        `${location} package must not import private src path from @dn/${privatePackage}: ${specifier}`,
      );
    }

    if (inPackageSrc && portableNoUiPackages.has(pkgName)) {
      const specifierRoot = packageRoot(specifier);
      if (
        specifier === "@dn/ui" ||
        specifier.startsWith("@dn/ui/") ||
        browserUiRoots.has(specifierRoot) ||
        targetRel?.startsWith("packages/ui/")
      ) {
        errors.push(
          `${location} portable package @dn/${pkgName} must not import browser UI dependency ${specifier}`,
        );
      }
    }

    if (isForbiddenNative(specifier)) {
      errors.push(
        `${location} portable package @dn/${pkgName} must not import native or Tauri runtime module ${specifier}`,
      );
    }

    if (isNodeBuiltin(specifier)) {
      errors.push(
        `${location} portable package @dn/${pkgName} must not import Node runtime module ${specifier}`,
      );
    }
  }

  function checkSiblingAppImport(file, specifier, line, context) {
    const relative = repoRelative(file);
    const location = `${relative}:${line}`;
    const appName = relative.split("/")[1] ?? "";
    const targetRel = relativeTarget(file, specifier, context.resolvedLocal);

    if (
      specifier.startsWith("@/") ||
      specifier === "@dn/data-navigator" ||
      specifier.startsWith("@dn/data-navigator/") ||
      specifier.includes("apps/data-navigator") ||
      targetRel?.startsWith("apps/data-navigator/")
    ) {
      errors.push(
        `${location} app ${appName} must not import data-navigator host module ${specifier}`,
      );
    }
  }

  const appFiles = walk(src);
  analyzeFiles(appFiles, checkImport);

  if (existsSync(packagesDir)) {
    analyzeFiles(walk(packagesDir), checkPackageImport);
  }

  analyzeFiles(walk(path.join(appRoot, "scripts")), () => {});

  if (existsSync(appsDir)) {
    for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== "data-navigator") {
        analyzeFiles(walk(path.join(appsDir, entry.name)), checkSiblingAppImport);
      }
    }
  }

  function reportCycles() {
    const state = new Map();
    const stack = [];
    const seenCycles = new Set();

    const visit = (node) => {
      state.set(node, 1);
      stack.push(node);
      for (const next of graph.get(node) ?? []) {
        const nextState = state.get(next) ?? 0;
        if (nextState === 1) {
          const start = stack.indexOf(next);
          const cycle = stack.slice(start).concat(next);
          const key = [...new Set(cycle)].sort().join("|");
          if (!seenCycles.has(key)) {
            seenCycles.add(key);
            const chain = cycle.map(repoRelative).join(" -> ");
            if (cycle.some((file) => isInside(file, packagesDir))) {
              errors.push(`Circular dependency in packages: ${chain}`);
            } else {
              warnings.push(`Circular dependency: ${chain}`);
            }
          }
        } else if (nextState === 0) {
          visit(next);
        }
      }
      stack.pop();
      state.set(node, 2);
    };

    for (const node of graph.keys()) {
      if ((state.get(node) ?? 0) === 0) visit(node);
    }
  }
  reportCycles();

  // The app must never touch the OS keyring / Secret Service. All secrets
  // live only in the login-password-encrypted local vault (dn-security
  // password_vault). OS-keyring custody breaks whenever the store is locked,
  // reset, or on another machine — and permanently orphans the encrypted data.
  {
    const rustManifests = [
      path.join(appRoot, "src-tauri", "Cargo.toml"),
      path.join(appRoot, "src-tauri", "Cargo.lock"),
    ];
    const cratesDir = path.join(appRoot, "src-tauri", "crates");
    if (existsSync(cratesDir)) {
      for (const entry of readdirSync(cratesDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          rustManifests.push(path.join(cratesDir, entry.name, "Cargo.toml"));
        }
      }
    }
    const forbiddenKeyringPattern = /keyring|secret[.-]service|secret_service|oo7\b|zbus-secret/i;
    for (const manifest of rustManifests) {
      if (!existsSync(manifest)) continue;
      if (forbiddenKeyringPattern.test(readFileSync(manifest, "utf8"))) {
        errors.push(
          `${repoRelative(manifest)}: OS keyring access is forbidden — secrets belong in the login-password vault (dn-security password_vault), never the OS keyring/Secret Service`,
        );
      }
    }
  }

  return { errors, warnings };
}

const modulePath = realpathSync(fileURLToPath(import.meta.url));
const invokedPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invokedPath === modulePath) {
  const { errors, warnings } = checkArchitecture();
  if (warnings.length > 0) {
    console.warn(`Architecture guard — ${warnings.length} advisory warning(s) (non-blocking):`);
    for (const warning of warnings) console.warn(`- ${warning}`);
  }
  if (errors.length > 0) {
    console.error("Architecture guard failed:");
    for (const violation of errors) console.error(`- ${violation}`);
    process.exit(1);
  }
  console.log(
    `Architecture guard passed.${warnings.length ? ` (${warnings.length} advisory warnings)` : ""}`,
  );
}
