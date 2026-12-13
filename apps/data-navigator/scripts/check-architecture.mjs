import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(appRoot, "../..");
const src = path.join(appRoot, "src");
const packagesDir = path.join(repoRoot, "packages");
const appsDir = path.join(repoRoot, "apps");
const sourceExt = new Set([".ts", ".tsx"]);

// Hard failures (block CI): the legacy-module retirement, moved feature UI,
// the shared-layer dependency budget, package independence, and portable constraints are actively enforced invariants.
const errors = [];
// Advisory only (printed, non-fatal): the core/platform independence rules
// mirror dependency-cruiser's `core-stays-independent` / `platform-stays-independent`,
// which are configured at WARN severity there. Store/query persistence
// legitimately reaches platform infra (drizzle/duckdb); keep this visible as
// debt without failing the build, so the two checkers stay consistent.
const warnings = [];

const portablePackages = new Set([
  "core",
  "data-engine",
  "data-import",
  "data-catalog",
  "ui",
  "analytics",
  "visualization",
  "ai-engine",
  "ai-assistant",
  "collaboration",
  "settings",
  "storage",
  "documents",
  "desktop",
  "plugin-sdk",
  "telecom",
]);

const forbiddenNativeModules = new Set([
  "electron",
  "@tauri-apps/api",
  "@tauri-apps/plugin-fs",
  "@tauri-apps/plugin-dialog",
  "@tauri-apps/plugin-shell",
  "@duckdb/node-api",
  "node-llama-cpp",
  "sqlite-vec",
  "better-sqlite3",
  "better-sqlite3-multiple-ciphers",
  "@hocuspocus/server",
  "bonjour-service",
]);

const nodeBuiltins = new Set(builtinModules);

function isForbiddenNative(specifier) {
  for (const mod of forbiddenNativeModules) {
    if (specifier === mod || specifier.startsWith(`${mod}/`)) {
      return true;
    }
  }
  return false;
}

function isNodeBuiltin(specifier) {
  if (specifier.startsWith("node:")) return true;
  return nodeBuiltins.has(specifier);
}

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

function rel(file) {
  if (file.startsWith(appRoot)) {
    return path.relative(appRoot, file).replaceAll(path.sep, "/");
  }
  return path.relative(repoRoot, file).replaceAll(path.sep, "/");
}

function area(file) {
  const relative = rel(file);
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

function checkImport(file, specifier, line) {
  const fileArea = area(file);
  const location = `${rel(file)}:${line}`;

  if (specifier.startsWith("@/features/") || specifier.startsWith("@/platform/")) {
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

  if (fileArea === "core") {
    if (
      specifier.startsWith("@/composition/") ||
      specifier.startsWith("@/app/") ||
      specifier.startsWith("@/components/")
    ) {
      warnings.push(`${location} core should stay independent of ${specifier}`);
    }
  }

  if (fileArea === "adapters") {
    if (
      specifier.startsWith("@/composition/") ||
      specifier.startsWith("@/app/") ||
      specifier.startsWith("@/components/")
    ) {
      warnings.push(`${location} adapters should stay independent of ${specifier}`);
    }
  }

  if (fileArea === "shared") {
    if (specifier.startsWith("@/") && specifier !== "@/shared/utils") {
      errors.push(`${location} shared must stay dependency-light: ${specifier}`);
    }
  }
}

function checkPackageImport(file, specifier, line) {
  const relative = rel(file);
  const location = `${relative}:${line}`;
  const parts = relative.split("/");
  const pkgName = parts[0] === "packages" ? parts[1] : "";

  if (
    specifier.startsWith("@/") ||
    specifier === "@dn/data-navigator" ||
    specifier.startsWith("@dn/data-navigator/") ||
    specifier.includes("apps/data-navigator")
  ) {
    errors.push(`${location} package must not import host module ${specifier}`);
  }

  if (specifier.startsWith("../") && specifier.includes("/apps/")) {
    errors.push(`${location} package must not import host path ${specifier}`);
  }

  if (specifier.startsWith("@dn/app-")) {
    errors.push(`${location} package must not import application module ${specifier}`);
  }

  if (specifier.startsWith("@/lib/") || specifier.includes("/lib/legacy")) {
    errors.push(`${location} package imports retired legacy module ${specifier}`);
  }

  if (portablePackages.has(pkgName)) {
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
}

function checkAppImport(file, specifier, line) {
  const relative = rel(file);
  const location = `${relative}:${line}`;
  const parts = relative.split("/");
  const appName = parts[0] === "apps" ? parts[1] : "";

  if (
    specifier.startsWith("@/") ||
    specifier === "@dn/data-navigator" ||
    specifier.startsWith("@dn/data-navigator/") ||
    specifier.includes("apps/data-navigator")
  ) {
    errors.push(
      `${location} app ${appName} must not import data-navigator host module ${specifier}`,
    );
  }

  if (specifier.startsWith("../") && specifier.includes("/apps/data-navigator")) {
    errors.push(`${location} app ${appName} must not import data-navigator host path ${specifier}`);
  }
}

const importPattern =
  /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

function analyzeFiles(files, checker) {
  for (const file of files) {
    if (!statSync(file).isFile()) continue;
    const text = readFileSync(file, "utf8");
    const lineStarts = [0];
    for (let i = 0; i < text.length; i += 1) {
      if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
    }

    let match;
    while ((match = importPattern.exec(text)) !== null) {
      const specifier = match[1] ?? match[2] ?? match[3];
      if (!specifier) continue;
      const index = match.index;
      let low = 0;
      let high = lineStarts.length - 1;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (lineStarts[mid] <= index) low = mid + 1;
        else high = mid - 1;
      }
      checker(file, specifier, high + 1);
    }
  }
}

// 1. Check host app files
analyzeFiles(walk(src), checkImport);

// 2. Check packages for independence from host and portable constraints
if (existsSync(packagesDir)) {
  analyzeFiles(walk(packagesDir), checkPackageImport);
}

// 3. Check sibling apps for independence from data-navigator host
if (existsSync(appsDir)) {
  const appEntries = readdirSync(appsDir, { withFileTypes: true });
  for (const entry of appEntries) {
    if (entry.isDirectory() && entry.name !== "data-navigator") {
      analyzeFiles(walk(path.join(appsDir, entry.name)), checkAppImport);
    }
  }
}

// 4. The app must never touch the OS keyring / Secret Service. All secrets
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
        `${path.relative(repoRoot, manifest)}: OS keyring access is forbidden — secrets belong in the login-password vault (dn-security password_vault), never the OS keyring/Secret Service`,
      );
    }
  }
}

if (warnings.length > 0) {
  console.warn(
    `Architecture guard — ${warnings.length} advisory warning(s) (mirror dependency-cruiser, non-blocking):`,
  );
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
