#!/usr/bin/env node
/**
 * Guardrail: telecom components should not import query layers or build charts inline.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const COMPONENTS_DIR = path.join(ROOT, "src/features/telecom/components");

const FORBIDDEN_IMPORTS = [
  /from\s+["']@\/features\/telecom\/lib\/queries["']/,
  /from\s+["']@\/features\/telecom\/lib\/period-queries["']/,
  /from\s+["']@\/features\/telecom\/lib\/insights["']/,
  /from\s+["']@\/features\/telecom\/lib\/status-definitions["']/,
  /from\s+["']@\/features\/telecom\/lib\/status-presentation["']/,
  /from\s+["']@\/features\/telecom\/lib\/sql["']/,
  /from\s+["']@\/features\/telecom\/lib\/channel-view-model["']/,
  /from\s+["']@\/features\/telecom\/lib\/ai-agent["']/,
  /from\s+["']@\/features\/telecom\/lib\/alert-view-model["']/,
  /from\s+["']@\/features\/telecom\/lib\/kpi-view-model["']/,
  /from\s+["']@\/features\/telecom\/lib\/status-mapping-domain["']/,
  /from\s+["']@\/features\/telecom\/lib\/overview-model["']/,
  /from\s+["']@\/features\/telecom\/lib\/canal-rule-domain["']/,
  /from\s+["']@\/features\/telecom\/lib\/canal-config["']/,
  /from\s+["']@\/features\/telecom\/lib\/canal-compare-model["']/,
  /from\s+["']@\/features\/telecom\/lib\/canal-dates["']/,
  /from\s+["']@\/features\/telecom\/lib\/canal-tab-layout["']/,
  /from\s+["']@\/features\/telecom\/lib\/chart-view-models["']/,
  /from\s+["']@\/features\/telecom\/lib\/telecom-view-models["']/,
  /from\s+["']@\/features\/telecom\/lib\/period-view-model["']/,
  /from\s+["']@\/features\/telecom\/lib\/telecom-time-store["']/,
];

const ALLOWLIST = new Set(["echart.tsx"]);

/** Presentational-only hooks allowed in components (DOM/theme/virtualization). */
const USE_HOOK_ALLOWLIST = new Set(["echart.tsx", "anim-counter.tsx", "status-config-panel.tsx"]);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...(await walk(full)));
    else if (e.name.endsWith(".tsx") || e.name.endsWith(".ts")) files.push(full);
  }
  return files;
}

const files = await walk(COMPONENTS_DIR);
const violations = [];

for (const file of files) {
  const rel = path.relative(COMPONENTS_DIR, file);
  if (ALLOWLIST.has(rel)) continue;
  const src = await readFile(file, "utf8");
  for (const re of FORBIDDEN_IMPORTS) {
    if (re.test(src)) {
      violations.push({ file: rel, rule: re.source });
    }
  }
  if (/from\s+["']@\/features\/telecom\/lib\/chart-options["']/.test(src)) {
    violations.push({ file: rel, rule: "chart-options import (use chart-view-models + hooks)" });
  }
  if (rel.endsWith(".ts") && /export function use[A-Z]/.test(src)) {
    violations.push({ file: rel, rule: "hook module under components/ (move to hooks/)" });
  }
  if (rel.endsWith(".tsx") && !USE_HOOK_ALLOWLIST.has(rel) && /\buse(Callback|Memo)\(/.test(src)) {
    violations.push({
      file: rel,
      rule: "useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
    });
  }
}

if (violations.length > 0) {
  console.error("Telecom dumb-UI check failed:\n");
  for (const v of violations) {
    console.error(`  ${v.file}: ${v.rule}`);
  }
  process.exit(1);
}

console.log(`Telecom dumb-UI check passed (${files.length} files under components/).`);
