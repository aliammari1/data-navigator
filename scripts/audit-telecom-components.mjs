#!/usr/bin/env node
/**
 * Human-readable audit manifest for src/features/telecom/components.
 * Run after check-telecom-dumb-ui.mjs (CI should run both).
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const COMPONENTS_DIR = path.join(ROOT, "src/features/telecom/components");

const ALLOWED_LIB_PREFIXES = [
  "@/features/telecom/lib/format",
  "@/features/telecom/lib/telecom-presentation",
  "@/features/telecom/lib/telecom-data-types",
  "@/features/telecom/lib/report-engine",
  "@/features/telecom/lib/overview-flow-graph",
  "@/features/telecom/lib/analytics-sqlite-snapshot",
  "@/features/telecom/lib/telecom-dataset",
  "@/features/telecom/lib/telecom-time-store",
  "@/features/telecom/lib/canal-groups",
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...(await walk(full)));
    else if (e.name.endsWith(".tsx") || e.name.endsWith(".ts")) files.push(full);
  }
  return files.sort();
}

const files = await walk(COMPONENTS_DIR);
const rows = [];

for (const file of files) {
  const rel = path.relative(COMPONENTS_DIR, file);
  const src = await readFile(file, "utf8");
  const hooks = (src.match(/@\/features\/telecom\/hooks\//g) ?? []).length;
  const presentation = src.includes("telecom-presentation");
  const hasMemoCallback = /\buse(Callback|Memo)\(/.test(src);
  const hasEffect = /\buseEffect\(/.test(src);
  const libImports = [...src.matchAll(/from\s+["'](@\/features\/telecom\/lib\/[^"']+)["']/g)].map(
    (m) => m[1],
  );
  const otherLib = libImports.filter(
    (p) => !ALLOWED_LIB_PREFIXES.some((ok) => p === ok || p.startsWith(ok)),
  );
  rows.push({
    file: rel,
    hooks,
    presentation,
    hasMemoCallback,
    hasEffect,
    otherLib: otherLib.length ? otherLib.join(", ") : "—",
  });
}

console.log(`Telecom components audit (${rows.length} files)\n`);
console.log("file | hooks | presentation | useMemo/Callback | useEffect | other lib imports");
for (const r of rows) {
  console.log(
    `${r.file} | ${r.hooks} | ${r.presentation ? "yes" : "no"} | ${r.hasMemoCallback ? "yes" : "no"} | ${r.hasEffect ? "yes" : "no"} | ${r.otherLib}`,
  );
}
