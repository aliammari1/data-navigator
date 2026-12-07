#!/usr/bin/env node
/**
 * Reclaims disk space from Next.js, Turborepo, and Rust/Tauri build caches
 * without touching `node_modules`, downloaded AI models, or sidecar binaries.
 *
 * Usage:
 *   node tooling/scripts/clean-caches.mjs           # light clean (keeps Cargo deps)
 *   node tooling/scripts/clean-caches.mjs --all     # full clean (removes src-tauri/target)
 *   node tooling/scripts/clean-caches.mjs --dry-run # preview sizes without deleting
 */

import { existsSync, lstatSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = new Set(process.argv.slice(2));
const cleanAll = args.has("--all");
const dryRun = args.has("--dry-run");

const TARGETS = cleanAll
  ? [
      ".turbo",
      "apps/data-navigator/.next",
      "apps/data-navigator/out",
      "apps/data-navigator/.turbo",
      "apps/data-navigator/coverage",
      "apps/data-navigator/src-tauri/target",
    ]
  : [
      ".turbo",
      "apps/data-navigator/.next",
      "apps/data-navigator/out",
      "apps/data-navigator/.turbo",
      "apps/data-navigator/coverage",
      "apps/data-navigator/src-tauri/target/debug/incremental",
      "apps/data-navigator/src-tauri/target/release",
    ];

function dirSizeBytes(targetPath) {
  let total = 0;
  try {
    const stat = lstatSync(targetPath);
    if (stat.isSymbolicLink()) return 0;
    if (!stat.isDirectory()) return stat.size;
    for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
      total += dirSizeBytes(path.join(targetPath, entry.name));
    }
  } catch {
    // ignore transient or inaccessible entries
  }
  return total;
}

function formatSize(bytes) {
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / 1024 ** 2;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

let reclaimed = 0;
let removedCount = 0;

for (const rel of TARGETS) {
  const abs = path.join(ROOT, rel);
  if (!existsSync(abs)) continue;
  const bytes = dirSizeBytes(abs);
  reclaimed += bytes;
  removedCount++;
  console.log(`${dryRun ? "[dry-run] would remove" : "removed"} ${rel} (${formatSize(bytes)})`);
  if (!dryRun) {
    rmSync(abs, { recursive: true, force: true });
  }
}

if (removedCount === 0) {
  console.log("Nothing to clean.");
} else {
  console.log(
    `${dryRun ? "Would reclaim" : "Reclaimed"} ${formatSize(reclaimed)} across ${removedCount} path(s).`,
  );
}
