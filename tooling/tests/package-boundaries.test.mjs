import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dependencyCruiser = path.join(
  repositoryRoot,
  "apps/data-navigator/node_modules/dependency-cruiser/src/main/index.mjs",
);
const configuration = path.join(repositoryRoot, ".dependency-cruiser.js");
const { cruise } = await import(pathToFileURL(dependencyCruiser).href);
const rules = createRequire(import.meta.url)(configuration);
const workspaces = [];

async function fixture(files) {
  const root = await mkdtemp(path.join(os.tmpdir(), "dn-package-boundaries-"));
  workspaces.push(root);
  for (const [relativePath, contents] of Object.entries(files)) {
    const destination = path.join(root, relativePath);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, contents);
  }
  return root;
}

async function scan(root, targets = ["packages"]) {
  const previousDirectory = process.cwd();
  try {
    process.chdir(root);
    const result = await cruise(targets, {
      ...rules.options,
      validate: true,
      ruleSet: { forbidden: rules.forbidden },
    });
    return result.output.summary;
  } finally {
    process.chdir(previousDirectory);
  }
}

afterEach(async () => {
  await Promise.all(workspaces.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

test("package scan accepts an isolated package", async () => {
  const root = await fixture({ "packages/settings/src/index.ts": "export const ok = true;\n" });
  const result = await scan(root);
  assert.equal(result.error, 0);
  assert.equal(result.totalCruised, 1);
});

test("package scan rejects a package importing application source", async () => {
  const root = await fixture({
    "apps/data-navigator/src/private.ts": "export const secret = true;\n",
    "packages/core/src/index.ts":
      'import { secret } from "../../../apps/data-navigator/src/private";\nexport { secret };\n',
  });
  const result = await scan(root);
  assert.equal(result.error, 1);
  assert.ok(
    result.violations.some((violation) => violation.rule.name === "packages-do-not-import-host"),
  );
});

test("package scan rejects Node builtins from actual and future capability packages", async () => {
  const root = await fixture({
    "packages/settings/src/index.ts": 'import fs from "node:fs";\nexport { fs };\n',
    "packages/data-engine/src/index.ts": 'import path from "node:path";\nexport { path };\n',
    "packages/desktop/src/index.ts": 'import os from "node:os";\nexport { os };\n',
    "packages/ai-engine/src/index.ts": 'import crypto from "node:crypto";\nexport { crypto };\n',
    "packages/telecom/src/index.ts": 'import url from "node:url";\nexport { url };\n',
  });
  const result = await scan(root);
  const privilegedViolations = result.violations.filter(
    (violation) => violation.rule.name === "portable-packages-no-privileged-runtime",
  );
  assert.equal(privilegedViolations.length, 5);
});

test("package scan rejects Tauri and native runtime imports from packages", async () => {
  const root = await fixture({
    "node_modules/@tauri-apps/api/core.js": "export function invoke() {}\n",
    "node_modules/@duckdb/node-api/index.js": "export const DuckDBInstance = {};\n",
    "packages/desktop/src/index.ts":
      'import { invoke } from "@tauri-apps/api/core";\nexport { invoke };\n',
    "packages/data-engine/src/index.ts":
      'import { DuckDBInstance } from "@duckdb/node-api";\nexport { DuckDBInstance };\n',
  });
  const result = await scan(root);
  const nativeViolations = result.violations.filter(
    (violation) => violation.rule.name === "portable-packages-no-native-dependencies",
  );
  assert.equal(nativeViolations.length, 2);
});

test("package scan rejects UI and React imports from non-UI portable packages", async () => {
  const root = await fixture({
    "packages/ui/src/index.ts": "export const Button = () => null;\n",
    "packages/data-engine/src/index.ts":
      'import { Button } from "../../ui/src/index";\nexport { Button };\n',
    "packages/ai-engine/src/index.ts": 'import { useState } from "react";\nexport { useState };\n',
  });
  const result = await scan(root);
  const browserViolations = result.violations.filter(
    (violation) => violation.rule.name === "portable-packages-no-browser-dependencies",
  );
  assert.equal(browserViolations.length, 2);
});

test("package scan rejects private cross-package src imports", async () => {
  const root = await fixture({
    "packages/core/src/internal.ts": "export const internal = 1;\n",
    "packages/visualization/src/index.ts":
      'import { internal } from "../../core/src/internal";\nexport { internal };\n',
  });
  const result = await scan(root);
  assert.ok(
    result.violations.some(
      (violation) => violation.rule.name === "packages-no-private-cross-package-imports",
    ),
  );
});

test("package scan rejects circular dependencies inside packages", async () => {
  const root = await fixture({
    "packages/analytics/src/a.ts": 'import { b } from "./b";\nexport const a = b;\n',
    "packages/analytics/src/b.ts": 'import { a } from "./a";\nexport const b = a;\n',
  });
  const result = await scan(root);
  const cycleErrors = result.violations.filter(
    (violation) =>
      violation.rule.name === "no-circular-in-packages" && violation.rule.severity === "error",
  );
  assert.ok(cycleErrors.length >= 1);
});

test("package scan enforces ownership-map dependency direction", async () => {
  const root = await fixture({
    "node_modules/@dn/ai-assistant/index.js": "export const assistant = 1;\n",
    "node_modules/@dn/telecom/index.js": "export const telecom = 1;\n",
    "node_modules/@dn/desktop/index.js": "export const desktop = 1;\n",
    "packages/analytics/src/index.ts":
      'import { assistant } from "@dn/ai-assistant";\nexport { assistant };\n',
    "packages/ai-assistant/src/index.ts":
      'import { telecom } from "@dn/telecom";\nexport { telecom };\n',
    "packages/visualization/src/index.ts":
      'import { desktop } from "@dn/desktop";\nexport { desktop };\n',
  });
  const result = await scan(root);
  const violatedRules = new Set(result.violations.map((violation) => violation.rule.name));
  assert.ok(violatedRules.has("analytics-no-ai-assistant"));
  assert.ok(violatedRules.has("ai-assistant-no-telecom"));
  assert.ok(violatedRules.has("visualization-no-desktop"));
});

test("package scan keeps @dn/telecom independent of analytics and the assistant", async () => {
  const root = await fixture({
    "node_modules/@dn/ai-assistant/index.js": "export const assistant = 1;\n",
    "node_modules/@dn/telecom/index.js": "export const telecom = 1;\n",
    "packages/analytics/src/index.ts":
      'import { telecom } from "@dn/telecom";\nexport { telecom };\n',
    "packages/telecom/src/index.ts":
      'import { assistant } from "@dn/ai-assistant";\nexport { assistant };\n',
  });
  const result = await scan(root);
  const violatedRules = new Set(result.violations.map((violation) => violation.rule.name));
  assert.ok(violatedRules.has("analytics-no-telecom"));
  assert.ok(violatedRules.has("telecom-no-ai-assistant"));
});

test("renderer scan keeps Tauri API imports inside platform and adapters", async () => {
  const root = await fixture({
    "node_modules/@tauri-apps/api/core.js": "export function invoke() {}\n",
    "apps/data-navigator/src/composition/demo/view.ts":
      'import { invoke } from "@tauri-apps/api/core";\nexport { invoke };\n',
    "apps/data-navigator/src/adapters/tauri-host.ts":
      'import { invoke } from "@tauri-apps/api/core";\nexport { invoke };\n',
  });
  const result = await scan(root, ["apps/data-navigator/src"]);
  const tauriViolations = result.violations.filter(
    (violation) => violation.rule.name === "renderer-tauri-only-in-adapters",
  );
  assert.equal(tauriViolations.length, 1);
  assert.equal(tauriViolations[0].from, "apps/data-navigator/src/composition/demo/view.ts");
});
