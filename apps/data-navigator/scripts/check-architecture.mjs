import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(appRoot, "../..");
const src = path.join(appRoot, "src");
const packagesDir = path.join(repoRoot, "packages");
const sourceExt = new Set([".ts", ".tsx"]);

// Hard failures (block CI): the legacy-module retirement, moved feature UI,
// the shared-layer dependency budget, and package independence are actively enforced invariants.
const errors = [];
// Advisory only (printed, non-fatal): the core/platform independence rules
// mirror dependency-cruiser's `core-stays-independent` / `platform-stays-independent`,
// which are configured at WARN severity there. Store/query persistence
// legitimately reaches platform infra (drizzle/duckdb); keep this visible as
// debt without failing the build, so the two checkers stay consistent.
const warnings = [];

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
  if (relative.startsWith("src/features/")) return "features";
  if (relative.startsWith("src/platform/")) return "platform";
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
      specifier.startsWith("@/features/") ||
      specifier.startsWith("@/platform/") ||
      specifier.startsWith("@/app/") ||
      specifier.startsWith("@/components/")
    ) {
      warnings.push(`${location} core should stay independent of ${specifier}`);
    }
  }

  if (fileArea === "platform") {
    if (
      specifier.startsWith("@/features/") ||
      specifier.startsWith("@/app/") ||
      specifier.startsWith("@/components/")
    ) {
      warnings.push(`${location} platform should stay independent of ${specifier}`);
    }
  }

  if (fileArea === "shared") {
    if (specifier.startsWith("@/") && specifier !== "@/shared/utils") {
      errors.push(`${location} shared must stay dependency-light: ${specifier}`);
    }
  }
}

function checkPackageImport(file, specifier, line) {
  const location = `${rel(file)}:${line}`;

  if (
    specifier.startsWith("@/") ||
    specifier === "@dn/data-navigator" ||
    specifier.startsWith("@dn/data-navigator/")
  ) {
    errors.push(`${location} package must not import host module ${specifier}`);
  }

  if (specifier.startsWith("../") && specifier.includes("/apps/")) {
    errors.push(`${location} package must not import host path ${specifier}`);
  }

  if (specifier.startsWith("@/lib/") || specifier.includes("/lib/legacy")) {
    errors.push(`${location} package imports retired legacy module ${specifier}`);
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

// 2. Check packages for independence from host
if (existsSync(packagesDir)) {
  analyzeFiles(walk(packagesDir), checkPackageImport);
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
