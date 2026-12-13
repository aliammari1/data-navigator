#!/usr/bin/env node
/**
 * Guardrail: telecom components should not import query layers or build charts inline.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
// Components moved to `@dn/telecom`; the guard scans the package owner, not app shims.
const COMPONENTS_DIR = path.resolve(ROOT, "../../packages/telecom/src/ui/components");

/** Matches a telecom domain module imported via the package specifier or a package-relative path. */
function domainImport(name) {
  return new RegExp(`from\\s+["'](?:@dn/telecom/domain|(?:\\.\\./)+domain)/${name}["']`);
}

const FORBIDDEN_IMPORTS = [
  "queries",
  "period-queries",
  "insights",
  "status-definitions",
  "status-presentation",
  "sql",
  "channel-view-model",
  "ai-agent",
  "alert-view-model",
  "kpi-view-model",
  "status-mapping",
  "overview-model",
  "canal-rules",
  "canal-config",
  "canal-compare-model",
  "canal-dates",
  "canal-tab-layout",
  "chart-view-models",
  "telecom-view-models",
  "period-view-model",
  "telecom-time-store",
];

const ALLOWLIST = new Set(["echart.tsx"]);

/** Presentational-only hooks allowed in components (DOM/theme/virtualization). */
const USE_HOOK_ALLOWLIST = new Set(["echart.tsx", "anim-counter.tsx", "status-config-panel.tsx"]);

/**
 * Violations that already existed at HEAD (components in `src/features/telecom/components`
 * failed this guard before the move to `@dn/telecom`), plus three components that were
 * uncommitted work at HEAD. The guard is a ratchet: anything not listed fails, and entries
 * that no longer reproduce must be removed.
 */
const KNOWN_VIOLATIONS = new Set([
  "anomaly-detector-panel.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "canal-share-chart.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "channel-rule-criteria.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "config-tab.tsx: forbidden domain import: canal-rules",
  "hourly-chart.tsx: forbidden domain import: telecom-time-store",
  "hourly-chart.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "hourly-heatmap-matrix.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "period-compare-panel.tsx: forbidden domain import: period-view-model",
  "region-treemap.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "revenue-config-panel.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "revenue-tab.tsx: chart-options import (use chart-view-models + hooks)",
  "revenue-tab.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "spec-yaml-panel.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "status-dictionary-modal.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "telecom-period-bar.tsx: forbidden domain import: telecom-time-store",
  "telecom-playback-scrubber.tsx: forbidden domain import: telecom-time-store",
  "telecom-playback-scrubber.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
  "telecom-sla-banner.tsx: forbidden domain import: telecom-time-store",
  "telecom-sla-banner.tsx: useCallback/useMemo in component (move logic to hooks/ or lib view-models)",
]);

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
  for (const name of FORBIDDEN_IMPORTS) {
    if (domainImport(name).test(src)) {
      violations.push({ file: rel, rule: `forbidden domain import: ${name}` });
    }
  }
  if (domainImport("chart-options").test(src)) {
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

const MIN_FILES = 20;
if (files.length < MIN_FILES) {
  console.error(
    `Telecom dumb-UI check scanned only ${files.length} files under ${COMPONENTS_DIR}; expected at least ${MIN_FILES}.`,
  );
  process.exit(1);
}

const found = new Set(violations.map((v) => `${v.file}: ${v.rule}`));
const fresh = [...found].filter((v) => !KNOWN_VIOLATIONS.has(v));
const stale = [...KNOWN_VIOLATIONS].filter((v) => !found.has(v));

if (fresh.length > 0 || stale.length > 0) {
  console.error("Telecom dumb-UI check failed:\n");
  for (const v of fresh) console.error(`  new violation: ${v}`);
  for (const v of stale) console.error(`  stale baseline entry (fixed? remove it): ${v}`);
  process.exit(1);
}

console.log(
  `Telecom dumb-UI check passed (${files.length} files under packages/telecom components; ${found.size} baselined violations, 0 new).`,
);
