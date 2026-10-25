import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  prepareStandalone,
  resolveStandaloneDir,
  resolveStandaloneLayout,
} from "./prepare-standalone.mjs";

console.log("[test-standalone-resolution] Starting standalone resolution test suite...");

const tempBase = fs.mkdtempSync(path.join(os.tmpdir(), "standalone-resolution-test-"));

try {
  // ─── Test 1: Monorepo-traced standalone layout ───────────────────────────
  console.log("[test-standalone-resolution] Test 1: Monorepo layout resolution & asset staging");
  const monorepoRoot = path.join(tempBase, "monorepo-app");
  const monorepoStandalone = path.join(monorepoRoot, ".next", "standalone");
  const monorepoAppDir = path.join(monorepoStandalone, "apps", "data-navigator");
  const monorepoPublic = path.join(monorepoRoot, "public");
  const monorepoStatic = path.join(monorepoRoot, ".next", "static", "chunks");

  fs.mkdirSync(monorepoAppDir, { recursive: true });
  fs.mkdirSync(monorepoPublic, { recursive: true });
  fs.mkdirSync(monorepoStatic, { recursive: true });

  fs.writeFileSync(
    path.join(monorepoAppDir, "server.js"),
    "console.log('monorepo server');\nprocess.chdir(__dirname);\n",
    "utf8",
  );
  fs.writeFileSync(path.join(monorepoPublic, "brand.svg"), "<svg>monorepo</svg>", "utf8");
  fs.writeFileSync(path.join(monorepoStatic, "app.js"), "console.log('chunk');", "utf8");

  const monorepoLayout = resolveStandaloneLayout(monorepoStandalone);
  assert.strictEqual(monorepoLayout.layout, "monorepo", "Expected monorepo layout");
  assert.strictEqual(
    monorepoLayout.targetDir,
    monorepoAppDir,
    "Target dir should be apps/data-navigator",
  );
  assert.strictEqual(
    monorepoLayout.serverPath,
    path.join(monorepoAppDir, "server.js"),
    "Server path should resolve inside apps/data-navigator",
  );
  assert.strictEqual(
    resolveStandaloneDir(monorepoStandalone),
    monorepoAppDir,
    "resolveStandaloneDir helper mismatch",
  );

  const monorepoStaging = prepareStandalone({ root: monorepoRoot });
  assert.strictEqual(monorepoStaging.layout, "monorepo");

  // Assets in monorepo app standalone dir
  assert(
    fs.existsSync(path.join(monorepoAppDir, "public", "brand.svg")),
    "public/brand.svg missing in monorepo app target",
  );
  assert(
    fs.existsSync(path.join(monorepoAppDir, ".next", "static", "chunks", "app.js")),
    ".next/static missing in monorepo app target",
  );

  // Fallback assets copied to standalone base root
  assert(
    fs.existsSync(path.join(monorepoStandalone, "public", "brand.svg")),
    "public/brand.svg missing in standalone base root",
  );
  assert(
    fs.existsSync(path.join(monorepoStandalone, ".next", "static", "chunks", "app.js")),
    ".next/static missing in standalone base root",
  );

  // ─── Test 2: Standard standalone layout ──────────────────────────────────
  console.log("[test-standalone-resolution] Test 2: Standard layout resolution & asset staging");
  const standardRoot = path.join(tempBase, "standard-app");
  const standardStandalone = path.join(standardRoot, ".next", "standalone");
  const standardPublic = path.join(standardRoot, "public");
  const standardStatic = path.join(standardRoot, ".next", "static", "chunks");

  fs.mkdirSync(standardStandalone, { recursive: true });
  fs.mkdirSync(standardPublic, { recursive: true });
  fs.mkdirSync(standardStatic, { recursive: true });

  fs.writeFileSync(
    path.join(standardStandalone, "server.js"),
    "console.log('standard server');\nprocess.chdir(__dirname);\n",
    "utf8",
  );
  fs.writeFileSync(path.join(standardPublic, "favicon.ico"), "icon-binary", "utf8");
  fs.writeFileSync(path.join(standardStatic, "framework.js"), "console.log('framework');", "utf8");

  const standardLayout = resolveStandaloneLayout(standardStandalone);
  assert.strictEqual(standardLayout.layout, "standard", "Expected standard layout");
  assert.strictEqual(
    standardLayout.targetDir,
    standardStandalone,
    "Target dir should be standalone root",
  );
  assert.strictEqual(
    standardLayout.serverPath,
    path.join(standardStandalone, "server.js"),
    "Server path should resolve at standalone root",
  );
  assert.strictEqual(
    resolveStandaloneDir(standardStandalone),
    standardStandalone,
    "resolveStandaloneDir helper mismatch",
  );

  const standardStaging = prepareStandalone({ root: standardRoot });
  assert.strictEqual(standardStaging.layout, "standard");
  assert(
    fs.existsSync(path.join(standardStandalone, "public", "favicon.ico")),
    "public/favicon.ico missing in standard standalone target",
  );
  assert(
    fs.existsSync(path.join(standardStandalone, ".next", "static", "chunks", "framework.js")),
    ".next/static missing in standard standalone target",
  );

  // ─── Test 3: Determinism and heuristics ─────────────────────────────────
  console.log("[test-standalone-resolution] Test 3: Determinism across repeated resolutions");
  for (let i = 0; i < 20; i++) {
    const rMono = resolveStandaloneLayout(monorepoStandalone);
    assert.strictEqual(rMono.layout, "monorepo");
    assert.strictEqual(rMono.targetDir, monorepoAppDir);

    const rStd = resolveStandaloneLayout(standardStandalone);
    assert.strictEqual(rStd.layout, "standard");
    assert.strictEqual(rStd.targetDir, standardStandalone);
  }

  // Directory heuristic: apps/data-navigator exists even without server.js yet
  const heuristicRoot = path.join(tempBase, "heuristic-app");
  const heuristicStandalone = path.join(heuristicRoot, ".next", "standalone");
  const heuristicAppDir = path.join(heuristicStandalone, "apps", "data-navigator");
  fs.mkdirSync(heuristicAppDir, { recursive: true });

  const rHeuristic = resolveStandaloneLayout(heuristicStandalone);
  assert.strictEqual(rHeuristic.layout, "monorepo");
  assert.strictEqual(rHeuristic.targetDir, heuristicAppDir);

  // Fallback heuristic: empty standalone directory defaults to standard
  const emptyRoot = path.join(tempBase, "empty-app");
  const emptyStandalone = path.join(emptyRoot, ".next", "standalone");
  fs.mkdirSync(emptyStandalone, { recursive: true });

  const rEmpty = resolveStandaloneLayout(emptyStandalone);
  assert.strictEqual(rEmpty.layout, "standard");
  assert.strictEqual(rEmpty.targetDir, emptyStandalone);

  // ─── Test 4: Error handling on missing standalone directory ───────────────
  console.log("[test-standalone-resolution] Test 4: Error handling for missing directory");
  assert.throws(
    () => prepareStandalone({ root: path.join(tempBase, "does-not-exist") }),
    /Missing \.next\/standalone/,
    "Expected error when .next/standalone does not exist",
  );

  console.log("STANDALONE STAGING RESOLUTION OK");
} finally {
  try {
    fs.rmSync(tempBase, { recursive: true, force: true });
  } catch {}
}
